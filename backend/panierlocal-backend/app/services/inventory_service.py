from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.domain.inventory_rules import compute_inventory_status, merge_harvested_at
from app.domain.pricing import antigaspi_active
from app.domain.quantities import format_quantity
from app.models.base import utcnow
from app.models.catalog import Product
from app.models.enums import (
    AlertType,
    InventoryStatus,
    MovementType,
    ReferenceType,
    SupplyStatus,
    TransferStatus,
    UserRole,
)
from app.models.identity import User
from app.models.inventory import (
    Alert,
    InventoryMovement,
    StockTransfer,
    StockTransferItem,
    SupplyRequest,
    WarehouseInventory,
)
from app.schemas.common import PaginationEnvelope, to_iso_utc
from app.schemas.logistics import (
    AlertOut,
    AlertProductBrief,
    InventoryAdjustRequest,
    InventoryProductBrief,
    InventoryRowOut,
    InventoryWarehouseBrief,
)
from app.services.settings_service import get_antigaspi_params


def get_or_create_inventory(
    db: Session,
    warehouse_id: UUID,
    product_id: UUID,
    lock: bool = False,
) -> WarehouseInventory:
    stmt = select(WarehouseInventory).where(
        WarehouseInventory.warehouse_id == warehouse_id,
        WarehouseInventory.product_id == product_id,
    )
    if lock:
        stmt = stmt.with_for_update()
    inv = db.scalar(stmt)
    if inv is None:
        inv = WarehouseInventory(
            warehouse_id=warehouse_id,
            product_id=product_id,
            available_qty=Decimal("0.000"),
            reserved_qty=Decimal("0.000"),
            incoming_qty=Decimal("0.000"),
            min_threshold=Decimal("10.000"),
            reorder_qty=Decimal("50.000"),
            status=InventoryStatus.OUT_OF_STOCK,
        )
        db.add(inv)
        db.flush()
    return inv


def sync_inventory_status_and_alerts(
    db: Session,
    inv: WarehouseInventory,
    product_name_fr: str | None = None,
) -> int:
    """Recomputes inventory status and opens/resolves alerts (A7).
    Returns number of newly created alerts.
    """
    new_status_str = compute_inventory_status(inv.available_qty, inv.min_threshold)
    inv.status = InventoryStatus(new_status_str)
    now = utcnow()
    inv.updated_at = now

    if product_name_fr is None:
        prod = db.get(Product, inv.product_id)
        product_name_fr = prod.name_fr if prod else "Product"

    created = 0
    if inv.status == InventoryStatus.AVAILABLE:
        open_alerts = db.scalars(
            select(Alert).where(
                Alert.warehouse_id == inv.warehouse_id,
                Alert.product_id == inv.product_id,
                Alert.alert_type.in_([AlertType.LOW_STOCK, AlertType.OUT_OF_STOCK]),
                Alert.is_resolved.is_(False),
            )
        ).all()
        for alert in open_alerts:
            alert.is_resolved = True
            alert.resolved_at = now
        return 0

    target_alert_type = (
        AlertType.OUT_OF_STOCK
        if inv.status == InventoryStatus.OUT_OF_STOCK
        else AlertType.LOW_STOCK
    )
    existing = db.scalar(
        select(Alert).where(
            Alert.warehouse_id == inv.warehouse_id,
            Alert.product_id == inv.product_id,
            Alert.alert_type == target_alert_type,
            Alert.is_resolved.is_(False),
        )
    )
    if existing is None:
        msg = (
            f"{product_name_fr}: out of stock (0 left)"
            if target_alert_type == AlertType.OUT_OF_STOCK
            else f"{product_name_fr}: {inv.available_qty:.3f} left (threshold {inv.min_threshold:.3f})"
        )
        db.add(
            Alert(
                warehouse_id=inv.warehouse_id,
                product_id=inv.product_id,
                alert_type=target_alert_type,
                message=msg,
                is_resolved=False,
            )
        )
        created = 1
    return created


def apply_inventory_movement(
    db: Session,
    inv: WarehouseInventory,
    movement_type: MovementType,
    qty_delta: Decimal,
    reserved_delta: Decimal,
    reference_type: ReferenceType,
    reference_id: UUID | None,
    actor_id: UUID,
    note: str | None = None,
    incoming_harvested_at: datetime | None = None,
    product_name_fr: str | None = None,
) -> InventoryMovement:
    new_available = inv.available_qty + qty_delta
    new_reserved = inv.reserved_qty + reserved_delta
    if new_available < 0:
        raise AppError(
            status_code=409,
            code="INSUFFICIENT_STOCK",
            message="Inventory available_qty cannot go below zero",
            details=[
                {
                    "product_id": str(inv.product_id),
                    "requested": str(abs(qty_delta)),
                    "available": str(inv.available_qty),
                }
            ],
        )
    if new_reserved < 0:
        raise AppError(
            status_code=409,
            code="STATE_CONFLICT",
            message="Inventory reserved_qty cannot go below zero",
        )

    if qty_delta > 0 and incoming_harvested_at is not None:
        inv.harvested_at = merge_harvested_at(
            inv.available_qty, inv.harvested_at, incoming_harvested_at
        )

    inv.available_qty = new_available
    inv.reserved_qty = new_reserved

    movement = InventoryMovement(
        warehouse_id=inv.warehouse_id,
        product_id=inv.product_id,
        movement_type=movement_type,
        qty_delta=qty_delta,
        reserved_delta=reserved_delta,
        available_after=new_available,
        reference_type=reference_type,
        reference_id=reference_id,
        actor_id=actor_id,
        note=note,
    )
    db.add(movement)
    sync_inventory_status_and_alerts(db, inv, product_name_fr=product_name_fr)
    return movement


def reconcile_inventory_ledger(
    db: Session,
    warehouse_id: UUID,
    product_id: UUID,
) -> dict[str, Decimal | bool]:
    inv = db.scalar(
        select(WarehouseInventory).where(
            WarehouseInventory.warehouse_id == warehouse_id,
            WarehouseInventory.product_id == product_id,
        )
    )
    if inv is None:
        raise AppError(404, "NOT_FOUND", "Inventory row not found")

    sums = db.execute(
        select(
            func.coalesce(func.sum(InventoryMovement.qty_delta), Decimal("0.000")),
            func.coalesce(func.sum(InventoryMovement.reserved_delta), Decimal("0.000")),
        ).where(
            InventoryMovement.warehouse_id == warehouse_id,
            InventoryMovement.product_id == product_id,
        )
    ).one()
    sum_avail, sum_res = sums[0], sums[1]
    balanced = inv.available_qty == sum_avail and inv.reserved_qty == sum_res
    return {
        "available_qty": inv.available_qty,
        "sum_qty_delta": sum_avail,
        "reserved_qty": inv.reserved_qty,
        "sum_reserved_delta": sum_res,
        "matches": balanced,
        "ok": balanced,
    }


def reconcile_incoming_qty(
    db: Session,
    warehouse_id: UUID,
    product_id: UUID,
) -> dict[str, Decimal | bool]:
    inv = db.scalar(
        select(WarehouseInventory).where(
            WarehouseInventory.warehouse_id == warehouse_id,
            WarehouseInventory.product_id == product_id,
        )
    )
    if inv is None:
        raise AppError(404, "NOT_FOUND", "Inventory row not found")

    supply_in_transit = db.scalar(
        select(func.coalesce(func.sum(SupplyRequest.qty_requested), Decimal("0.000"))).where(
            SupplyRequest.dest_warehouse_id == warehouse_id,
            SupplyRequest.product_id == product_id,
            SupplyRequest.status == SupplyStatus.IN_TRANSIT,
        )
    ) or Decimal("0.000")

    transfer_in_transit = db.scalar(
        select(
            func.coalesce(
                func.sum(
                    func.coalesce(
                        StockTransferItem.qty_shipped,
                        StockTransferItem.qty_requested,
                    )
                ),
                Decimal("0.000"),
            )
        )
        .join(StockTransfer, StockTransferItem.transfer_id == StockTransfer.id)
        .where(
            StockTransfer.dest_warehouse_id == warehouse_id,
            StockTransferItem.product_id == product_id,
            StockTransfer.status == TransferStatus.IN_TRANSIT,
        )
    ) or Decimal("0.000")

    expected = supply_in_transit + transfer_in_transit
    return {
        "incoming_qty": inv.incoming_qty,
        "expected_incoming_qty": expected,
        "matches": inv.incoming_qty == expected,
    }


def serialize_inventory_row(
    inv: WarehouseInventory,
    antigaspi_hours: int,
    now: datetime,
) -> InventoryRowOut:
    unit = inv.product.unit_type.value
    is_ag = antigaspi_active(
        is_fresh=inv.product.is_fresh,
        harvested_at=inv.harvested_at,
        available_qty=inv.available_qty,
        threshold=inv.product.antigaspi_stock_threshold,
        now=now,
        hours=antigaspi_hours,
    )
    return InventoryRowOut(
        id=inv.id,
        warehouse=InventoryWarehouseBrief(
            id=inv.warehouse.id,
            code=inv.warehouse.code,
            name_fr=inv.warehouse.name_fr,
        ),
        product=InventoryProductBrief(
            id=inv.product.id,
            sku=inv.product.sku,
            name_fr=inv.product.name_fr,
            unit_type=inv.product.unit_type,
        ),
        available_qty=format_quantity(inv.available_qty, unit),
        reserved_qty=format_quantity(inv.reserved_qty, unit),
        incoming_qty=format_quantity(inv.incoming_qty, unit),
        min_threshold=format_quantity(inv.min_threshold, unit),
        reorder_qty=format_quantity(inv.reorder_qty, unit),
        harvested_at=to_iso_utc(inv.harvested_at),
        status=inv.status,
        antigaspi_active=is_ag,
        updated_at=to_iso_utc(inv.updated_at) or "",
    )


def list_warehouse_inventory(
    db: Session,
    current_user: User,
    status: InventoryStatus | None,
    q: str | None,
    warehouse_id: UUID | None,
    page: int,
    page_size: int,
) -> PaginationEnvelope[InventoryRowOut]:
    stmt = (
        select(WarehouseInventory)
        .join(Product, WarehouseInventory.product_id == Product.id)
        .options(
            selectinload(WarehouseInventory.warehouse),
            selectinload(WarehouseInventory.product),
        )
    )
    if current_user.role in {UserRole.LOCAL_MGR, UserRole.REGIONAL_MGR}:
        if current_user.assigned_warehouse_id is None:
            raise AppError(403, "FORBIDDEN", "No warehouse assigned to user")
        stmt = stmt.where(WarehouseInventory.warehouse_id == current_user.assigned_warehouse_id)
    elif warehouse_id is not None:
        stmt = stmt.where(WarehouseInventory.warehouse_id == warehouse_id)

    if status is not None:
        stmt = stmt.where(WarehouseInventory.status == status)
    if q:
        stmt = stmt.where(func.lower(Product.name_fr).contains(q.strip().lower()))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(WarehouseInventory.updated_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    hours, _ = get_antigaspi_params(db)
    now = utcnow()
    return PaginationEnvelope(
        items=[serialize_inventory_row(r, hours, now) for r in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def adjust_warehouse_inventory(
    db: Session,
    current_user: User,
    payload: InventoryAdjustRequest,
) -> InventoryRowOut:
    if current_user.role in {UserRole.LOCAL_MGR, UserRole.REGIONAL_MGR}:
        target_wh_id = current_user.assigned_warehouse_id
        if target_wh_id is None:
            raise AppError(403, "FORBIDDEN", "No warehouse assigned to user")
    else:
        target_wh_id = payload.warehouse_id or current_user.assigned_warehouse_id
        if target_wh_id is None:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "warehouse_id is required for ADMIN adjustments",
                details=[{"field": "warehouse_id", "message": "Field required"}],
            )

    product = db.get(Product, payload.product_id)
    if product is None:
        raise AppError(404, "NOT_FOUND", "Product not found")

    inv = get_or_create_inventory(db, target_wh_id, payload.product_id, lock=True)
    apply_inventory_movement(
        db=db,
        inv=inv,
        movement_type=MovementType.ADJUSTMENT,
        qty_delta=payload.qty_delta,
        reserved_delta=Decimal("0.000"),
        reference_type=ReferenceType.MANUAL,
        reference_id=None,
        actor_id=current_user.id,
        note=payload.reason,
        incoming_harvested_at=payload.harvested_at,
        product_name_fr=product.name_fr,
    )
    db.commit()

    loaded = db.scalar(
        select(WarehouseInventory)
        .options(
            selectinload(WarehouseInventory.warehouse),
            selectinload(WarehouseInventory.product),
        )
        .where(WarehouseInventory.id == inv.id)
    )
    hours, _ = get_antigaspi_params(db)
    return serialize_inventory_row(loaded, hours, utcnow())


def list_alerts(
    db: Session,
    current_user: User,
    is_resolved: bool,
    alert_type: AlertType | None,
    page: int,
    page_size: int,
) -> PaginationEnvelope[AlertOut]:
    stmt = (
        select(Alert).options(selectinload(Alert.product)).where(Alert.is_resolved.is_(is_resolved))
    )
    if current_user.role in {UserRole.LOCAL_MGR, UserRole.REGIONAL_MGR}:
        if current_user.assigned_warehouse_id is None:
            raise AppError(403, "FORBIDDEN", "No warehouse assigned to user")
        stmt = stmt.where(Alert.warehouse_id == current_user.assigned_warehouse_id)
    if alert_type is not None:
        stmt = stmt.where(Alert.alert_type == alert_type)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(Alert.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()

    items = [
        AlertOut(
            id=a.id,
            warehouse_id=a.warehouse_id,
            product=AlertProductBrief(id=a.product.id, name_fr=a.product.name_fr),
            alert_type=a.alert_type,
            message=a.message,
            is_resolved=a.is_resolved,
            created_at=to_iso_utc(a.created_at) or "",
            resolved_at=to_iso_utc(a.resolved_at),
        )
        for a in rows
    ]
    return PaginationEnvelope(items=items, page=page, page_size=page_size, total=total)
