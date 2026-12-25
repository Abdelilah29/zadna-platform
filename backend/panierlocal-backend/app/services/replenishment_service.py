from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.enums import (
    InventoryStatus,
    SupplyOrigin,
    SupplyStatus,
    TransferStatus,
    TransferType,
    WarehouseType,
)
from app.models.identity import Warehouse
from app.models.inventory import (
    StockTransfer,
    StockTransferItem,
    SupplyRequest,
    WarehouseInventory,
)
from app.schemas.logistics import ReplenishmentRunOut
from app.services.inventory_service import sync_inventory_status_and_alerts
from app.services.supply_service import generate_supply_number
from app.services.transfer_service import generate_transfer_number

OPEN_TRANSFER_STATUSES = (
    TransferStatus.REQUESTED,
    TransferStatus.APPROVED,
    TransferStatus.IN_TRANSIT,
)
OPEN_SUPPLY_STATUSES = (
    SupplyStatus.REQUESTED,
    SupplyStatus.APPROVED,
    SupplyStatus.IN_TRANSIT,
)


def _has_open_inbound_transfer(db: Session, dest_warehouse_id: UUID, product_id: UUID) -> bool:
    found = db.scalar(
        select(StockTransfer.id)
        .join(StockTransferItem, StockTransferItem.transfer_id == StockTransfer.id)
        .where(
            StockTransfer.dest_warehouse_id == dest_warehouse_id,
            StockTransferItem.product_id == product_id,
            StockTransfer.status.in_(OPEN_TRANSFER_STATUSES),
        )
        .limit(1)
    )
    return found is not None


def _has_open_supply_request(db: Session, dest_warehouse_id: UUID, product_id: UUID) -> bool:
    found = db.scalar(
        select(SupplyRequest.id)
        .where(
            SupplyRequest.dest_warehouse_id == dest_warehouse_id,
            SupplyRequest.product_id == product_id,
            SupplyRequest.status.in_(OPEN_SUPPLY_STATUSES),
        )
        .limit(1)
    )
    return found is not None


def _find_surplus_peer_rdc(
    db: Session, exclude_rdc_id: UUID, product_id: UUID, needed_qty: Decimal
) -> WarehouseInventory | None:
    rows = db.scalars(
        select(WarehouseInventory)
        .join(Warehouse, WarehouseInventory.warehouse_id == Warehouse.id)
        .where(
            Warehouse.type == WarehouseType.REGIONAL_DC,
            Warehouse.is_active.is_(True),
            Warehouse.id != exclude_rdc_id,
            WarehouseInventory.product_id == product_id,
        )
        .order_by(WarehouseInventory.available_qty.desc())
    ).all()
    for inv in rows:
        surplus = inv.available_qty - inv.min_threshold
        if surplus >= needed_qty:
            return inv
    return None


def run_replenishment_check(db: Session, actor_id: UUID) -> ReplenishmentRunOut:
    """Scans all active warehouse inventories and runs the 3-tier replenishment cascade:
    1) LOCAL_WILAYA low -> parent RDC (RDC_TO_LOCAL).
       If parent RDC is short -> peer RDC with surplus (RDC_TO_RDC) OR supplier (AUTO_REPLENISHMENT).
    2) REGIONAL_DC low -> peer RDC with surplus (RDC_TO_RDC) OR supplier (AUTO_REPLENISHMENT).
    Idempotent: skips if an open transfer/supply already exists for (dest_warehouse_id, product_id).
    """
    inventories = db.scalars(
        select(WarehouseInventory)
        .join(Warehouse, WarehouseInventory.warehouse_id == Warehouse.id)
        .options(
            selectinload(WarehouseInventory.warehouse),
            selectinload(WarehouseInventory.product),
        )
        .where(Warehouse.is_active.is_(True))
    ).all()

    checked = len(inventories)
    low_stock_found = 0
    transfers_created = 0
    supply_requests_created = 0
    alerts_created = 0

    for inv in inventories:
        if not inv.product.is_active:
            continue
        alerts_created += sync_inventory_status_and_alerts(
            db, inv, product_name_fr=inv.product.name_fr
        )
        if inv.status not in {InventoryStatus.LOW_STOCK, InventoryStatus.OUT_OF_STOCK}:
            continue

        low_stock_found += 1
        needed = inv.reorder_qty if inv.reorder_qty > 0 else Decimal("50.000")
        wh = inv.warehouse

        if wh.type == WarehouseType.LOCAL_WILAYA:
            if wh.parent_rdc_id is None:
                continue
            if _has_open_inbound_transfer(db, wh.id, inv.product_id):
                continue

            parent_inv = db.scalar(
                select(WarehouseInventory).where(
                    WarehouseInventory.warehouse_id == wh.parent_rdc_id,
                    WarehouseInventory.product_id == inv.product_id,
                )
            )
            parent_avail = parent_inv.available_qty if parent_inv else Decimal("0.000")

            # Create RDC -> Local transfer request
            tr_local = StockTransfer(
                transfer_number=generate_transfer_number(),
                transfer_type=TransferType.RDC_TO_LOCAL,
                source_warehouse_id=wh.parent_rdc_id,
                dest_warehouse_id=wh.id,
                status=TransferStatus.REQUESTED,
                trigger_inventory_id=inv.id,
                requested_by=actor_id,
            )
            db.add(tr_local)
            db.flush()
            db.add(
                StockTransferItem(
                    transfer_id=tr_local.id,
                    product_id=inv.product_id,
                    qty_requested=needed,
                )
            )
            transfers_created += 1

            # If parent RDC does not have enough stock, cascade upward from parent RDC
            if parent_avail < needed:
                if not _has_open_inbound_transfer(
                    db, wh.parent_rdc_id, inv.product_id
                ) and not _has_open_supply_request(db, wh.parent_rdc_id, inv.product_id):
                    peer = _find_surplus_peer_rdc(db, wh.parent_rdc_id, inv.product_id, needed)
                    if peer is not None:
                        tr_rdc = StockTransfer(
                            transfer_number=generate_transfer_number(),
                            transfer_type=TransferType.RDC_TO_RDC,
                            source_warehouse_id=peer.warehouse_id,
                            dest_warehouse_id=wh.parent_rdc_id,
                            parent_transfer_id=tr_local.id,
                            status=TransferStatus.REQUESTED,
                            trigger_inventory_id=inv.id,
                            requested_by=actor_id,
                        )
                        db.add(tr_rdc)
                        db.flush()
                        db.add(
                            StockTransferItem(
                                transfer_id=tr_rdc.id,
                                product_id=inv.product_id,
                                qty_requested=needed,
                            )
                        )
                        transfers_created += 1
                    else:
                        db.add(
                            SupplyRequest(
                                request_number=generate_supply_number(),
                                origin=SupplyOrigin.AUTO_REPLENISHMENT,
                                supplier_id=inv.product.supplier_id,
                                product_id=inv.product_id,
                                dest_warehouse_id=wh.parent_rdc_id,
                                qty_requested=needed,
                                status=SupplyStatus.REQUESTED,
                                trigger_inventory_id=inv.id,
                                requested_by=actor_id,
                            )
                        )
                        supply_requests_created += 1

        elif wh.type == WarehouseType.REGIONAL_DC:
            if _has_open_inbound_transfer(db, wh.id, inv.product_id) or _has_open_supply_request(
                db, wh.id, inv.product_id
            ):
                continue
            peer = _find_surplus_peer_rdc(db, wh.id, inv.product_id, needed)
            if peer is not None:
                tr_rdc = StockTransfer(
                    transfer_number=generate_transfer_number(),
                    transfer_type=TransferType.RDC_TO_RDC,
                    source_warehouse_id=peer.warehouse_id,
                    dest_warehouse_id=wh.id,
                    status=TransferStatus.REQUESTED,
                    trigger_inventory_id=inv.id,
                    requested_by=actor_id,
                )
                db.add(tr_rdc)
                db.flush()
                db.add(
                    StockTransferItem(
                        transfer_id=tr_rdc.id,
                        product_id=inv.product_id,
                        qty_requested=needed,
                    )
                )
                transfers_created += 1
            else:
                db.add(
                    SupplyRequest(
                        request_number=generate_supply_number(),
                        origin=SupplyOrigin.AUTO_REPLENISHMENT,
                        supplier_id=inv.product.supplier_id,
                        product_id=inv.product_id,
                        dest_warehouse_id=wh.id,
                        qty_requested=needed,
                        status=SupplyStatus.REQUESTED,
                        trigger_inventory_id=inv.id,
                        requested_by=actor_id,
                    )
                )
                supply_requests_created += 1

    db.commit()
    return ReplenishmentRunOut(
        inventories_checked=checked,
        low_stock_found=low_stock_found,
        transfers_created=transfers_created,
        supply_requests_created=supply_requests_created,
        alerts_created=alerts_created,
    )
