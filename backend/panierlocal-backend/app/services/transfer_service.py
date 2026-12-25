import secrets
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.domain.quantities import format_quantity
from app.models.base import utcnow
from app.models.catalog import Product
from app.models.enums import (
    MovementType,
    ReferenceType,
    TransferStatus,
    TransferType,
    UserRole,
    WarehouseType,
)
from app.models.identity import User, Warehouse
from app.models.inventory import StockTransfer, StockTransferItem
from app.schemas.common import PaginationEnvelope, to_iso_utc
from app.schemas.logistics import (
    InventoryWarehouseBrief,
    TransferCreate,
    TransferDispatchRequest,
    TransferItemOut,
    TransferItemProductBrief,
    TransferOut,
    TransferOverrideRequest,
    TransferReceiveRequest,
    TransferRejectRequest,
)
from app.services.inventory_service import (
    apply_inventory_movement,
    get_or_create_inventory,
)


def generate_transfer_number() -> str:
    now = utcnow()
    return f"TRF-{now.strftime('%Y%m%d')}-{secrets.token_hex(3).upper()}"


def _load_transfer_full(db: Session, transfer_id: UUID) -> StockTransfer:
    tr = db.scalar(
        select(StockTransfer)
        .options(
            selectinload(StockTransfer.source_warehouse),
            selectinload(StockTransfer.dest_warehouse),
            selectinload(StockTransfer.items).selectinload(StockTransferItem.product),
        )
        .where(StockTransfer.id == transfer_id)
    )
    if tr is None:
        raise AppError(404, "NOT_FOUND", "Stock transfer not found")
    return tr


def serialize_transfer(tr: StockTransfer) -> TransferOut:
    items_out: list[TransferItemOut] = []
    for item in tr.items:
        unit = item.product.unit_type.value
        items_out.append(
            TransferItemOut(
                product=TransferItemProductBrief(id=item.product.id, name_fr=item.product.name_fr),
                qty_requested=format_quantity(item.qty_requested, unit),
                qty_shipped=(
                    format_quantity(item.qty_shipped, unit)
                    if item.qty_shipped is not None
                    else None
                ),
                qty_received=(
                    format_quantity(item.qty_received, unit)
                    if item.qty_received is not None
                    else None
                ),
            )
        )
    return TransferOut(
        id=tr.id,
        transfer_number=tr.transfer_number,
        transfer_type=tr.transfer_type,
        status=tr.status,
        source_warehouse=InventoryWarehouseBrief(
            id=tr.source_warehouse.id,
            code=tr.source_warehouse.code,
            name_fr=tr.source_warehouse.name_fr,
        ),
        dest_warehouse=InventoryWarehouseBrief(
            id=tr.dest_warehouse.id,
            code=tr.dest_warehouse.code,
            name_fr=tr.dest_warehouse.name_fr,
        ),
        items=items_out,
        estimated_arrival_at=to_iso_utc(tr.estimated_arrival_at),
        created_at=to_iso_utc(tr.created_at) or "",
        approved_at=to_iso_utc(tr.approved_at),
        shipped_at=to_iso_utc(tr.shipped_at),
        received_at=to_iso_utc(tr.received_at),
    )


def list_transfers(
    db: Session,
    actor: User,
    status: TransferStatus | None,
    transfer_type: TransferType | None,
    direction: str | None,
    page: int,
    page_size: int,
) -> PaginationEnvelope[TransferOut]:
    stmt = select(StockTransfer).options(
        selectinload(StockTransfer.source_warehouse),
        selectinload(StockTransfer.dest_warehouse),
        selectinload(StockTransfer.items).selectinload(StockTransferItem.product),
    )
    if actor.role in {UserRole.LOCAL_MGR, UserRole.REGIONAL_MGR}:
        if actor.assigned_warehouse_id is None:
            raise AppError(403, "FORBIDDEN", "No warehouse assigned")
        wh_id = actor.assigned_warehouse_id
        if direction == "inbound":
            stmt = stmt.where(StockTransfer.dest_warehouse_id == wh_id)
        elif direction == "outbound":
            stmt = stmt.where(StockTransfer.source_warehouse_id == wh_id)
        else:
            stmt = stmt.where(
                or_(
                    StockTransfer.source_warehouse_id == wh_id,
                    StockTransfer.dest_warehouse_id == wh_id,
                )
            )
    if status is not None:
        stmt = stmt.where(StockTransfer.status == status)
    if transfer_type is not None:
        stmt = stmt.where(StockTransfer.transfer_type == transfer_type)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(StockTransfer.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return PaginationEnvelope(
        items=[serialize_transfer(r) for r in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def create_transfer(
    db: Session,
    actor: User,
    payload: TransferCreate | TransferOverrideRequest,
) -> TransferOut:
    if payload.source_warehouse_id == payload.dest_warehouse_id:
        raise AppError(422, "VALIDATION_ERROR", "Source and destination warehouses must differ")

    src = db.get(Warehouse, payload.source_warehouse_id)
    dst = db.get(Warehouse, payload.dest_warehouse_id)
    if src is None or dst is None:
        raise AppError(404, "NOT_FOUND", "Source or destination warehouse not found")

    if payload.transfer_type == TransferType.RDC_TO_LOCAL:
        if src.type != WarehouseType.REGIONAL_DC or dst.type != WarehouseType.LOCAL_WILAYA:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "RDC_TO_LOCAL requires source=REGIONAL_DC and dest=LOCAL_WILAYA",
            )
    elif payload.transfer_type == TransferType.RDC_TO_RDC:
        if src.type != WarehouseType.REGIONAL_DC or dst.type != WarehouseType.REGIONAL_DC:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "RDC_TO_RDC requires both source and dest to be REGIONAL_DC",
            )

    if actor.role == UserRole.LOCAL_MGR and actor.assigned_warehouse_id != dst.id:
        raise AppError(
            403, "FORBIDDEN", "LOCAL_MGR can only request inbound transfers for their warehouse"
        )
    if actor.role == UserRole.REGIONAL_MGR and actor.assigned_warehouse_id not in {src.id, dst.id}:
        raise AppError(
            403, "FORBIDDEN", "REGIONAL_MGR must be assigned to source or destination warehouse"
        )

    seen_products: set[UUID] = set()
    for item in payload.items:
        if item.product_id in seen_products:
            raise AppError(422, "VALIDATION_ERROR", "Duplicate product_id in transfer items")
        seen_products.add(item.product_id)
        if db.get(Product, item.product_id) is None:
            raise AppError(404, "NOT_FOUND", f"Product {item.product_id} not found")

    tr = StockTransfer(
        transfer_number=generate_transfer_number(),
        transfer_type=payload.transfer_type,
        source_warehouse_id=src.id,
        dest_warehouse_id=dst.id,
        status=TransferStatus.REQUESTED,
        requested_by=actor.id,
    )
    db.add(tr)
    db.flush()
    for item in payload.items:
        db.add(
            StockTransferItem(
                transfer_id=tr.id,
                product_id=item.product_id,
                qty_requested=item.qty_requested,
            )
        )
    db.commit()
    return serialize_transfer(_load_transfer_full(db, tr.id))


def _assert_source_manager_or_admin(actor: User, source_wh_id: UUID) -> None:
    if actor.role == UserRole.ADMIN:
        return
    if actor.role == UserRole.REGIONAL_MGR and actor.assigned_warehouse_id == source_wh_id:
        return
    raise AppError(403, "FORBIDDEN", "Only source REGIONAL_MGR or ADMIN can perform this action")


def _assert_dest_manager_or_admin(actor: User, dest_wh_id: UUID) -> None:
    if actor.role == UserRole.ADMIN:
        return
    if (
        actor.role in {UserRole.LOCAL_MGR, UserRole.REGIONAL_MGR}
        and actor.assigned_warehouse_id == dest_wh_id
    ):
        return
    raise AppError(
        403, "FORBIDDEN", "Only destination warehouse manager or ADMIN can receive this transfer"
    )


def approve_transfer(db: Session, transfer_id: UUID, actor: User) -> TransferOut:
    tr = db.scalar(select(StockTransfer).where(StockTransfer.id == transfer_id).with_for_update())
    if tr is None:
        raise AppError(404, "NOT_FOUND", "Stock transfer not found")
    _assert_source_manager_or_admin(actor, tr.source_warehouse_id)
    if tr.status != TransferStatus.REQUESTED:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Cannot approve transfer in status {tr.status.value}",
        )
    tr.status = TransferStatus.APPROVED
    tr.approved_by = actor.id
    tr.approved_at = utcnow()
    db.commit()
    return serialize_transfer(_load_transfer_full(db, tr.id))


def dispatch_transfer(
    db: Session,
    transfer_id: UUID,
    actor: User,
    payload: TransferDispatchRequest,
) -> TransferOut:
    tr = db.scalar(
        select(StockTransfer)
        .options(selectinload(StockTransfer.items).selectinload(StockTransferItem.product))
        .where(StockTransfer.id == transfer_id)
        .with_for_update()
    )
    if tr is None:
        raise AppError(404, "NOT_FOUND", "Stock transfer not found")
    _assert_source_manager_or_admin(actor, tr.source_warehouse_id)
    if tr.status != TransferStatus.APPROVED:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Transfer must be APPROVED before dispatch (currently {tr.status.value})",
        )

    ship_map = {i.product_id: i.qty_shipped for i in payload.items}
    for item in sorted(tr.items, key=lambda x: str(x.product_id)):
        qty_shipped = ship_map.get(item.product_id, item.qty_requested)
        item.qty_shipped = qty_shipped
        if qty_shipped > 0:
            src_inv = get_or_create_inventory(
                db, tr.source_warehouse_id, item.product_id, lock=True
            )
            apply_inventory_movement(
                db=db,
                inv=src_inv,
                movement_type=MovementType.TRANSFER_OUT,
                qty_delta=-qty_shipped,
                reserved_delta=Decimal("0.000"),
                reference_type=ReferenceType.STOCK_TRANSFER,
                reference_id=tr.id,
                actor_id=actor.id,
                note=f"Dispatched {tr.transfer_number}",
                product_name_fr=item.product.name_fr,
            )
            dst_inv = get_or_create_inventory(db, tr.dest_warehouse_id, item.product_id, lock=True)
            dst_inv.incoming_qty += qty_shipped

    tr.status = TransferStatus.IN_TRANSIT
    tr.shipped_at = utcnow()
    tr.estimated_arrival_at = payload.estimated_arrival_at
    db.commit()
    return serialize_transfer(_load_transfer_full(db, tr.id))


def receive_transfer(
    db: Session,
    transfer_id: UUID,
    actor: User,
    payload: TransferReceiveRequest,
) -> TransferOut:
    tr = db.scalar(
        select(StockTransfer)
        .options(selectinload(StockTransfer.items).selectinload(StockTransferItem.product))
        .where(StockTransfer.id == transfer_id)
        .with_for_update()
    )
    if tr is None:
        raise AppError(404, "NOT_FOUND", "Stock transfer not found")
    _assert_dest_manager_or_admin(actor, tr.dest_warehouse_id)
    if tr.status != TransferStatus.IN_TRANSIT:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Transfer must be IN_TRANSIT to receive (currently {tr.status.value})",
        )

    recv_map = {i.product_id: i.qty_received for i in payload.items}
    now = utcnow()
    for item in sorted(tr.items, key=lambda x: str(x.product_id)):
        shipped = item.qty_shipped if item.qty_shipped is not None else item.qty_requested
        qty_received = recv_map.get(item.product_id, shipped)
        item.qty_received = qty_received

        src_inv = get_or_create_inventory(db, tr.source_warehouse_id, item.product_id, lock=False)
        dst_inv = get_or_create_inventory(db, tr.dest_warehouse_id, item.product_id, lock=True)
        dst_inv.incoming_qty = max(Decimal("0.000"), dst_inv.incoming_qty - shipped)

        if qty_received > 0:
            apply_inventory_movement(
                db=db,
                inv=dst_inv,
                movement_type=MovementType.TRANSFER_IN,
                qty_delta=qty_received,
                reserved_delta=Decimal("0.000"),
                reference_type=ReferenceType.STOCK_TRANSFER,
                reference_id=tr.id,
                actor_id=actor.id,
                note=f"Received {tr.transfer_number}",
                incoming_harvested_at=src_inv.harvested_at or now,
                product_name_fr=item.product.name_fr,
            )

    tr.status = TransferStatus.RECEIVED
    tr.received_at = now
    db.commit()
    return serialize_transfer(_load_transfer_full(db, tr.id))


def reject_transfer(
    db: Session,
    transfer_id: UUID,
    actor: User,
    payload: TransferRejectRequest,
) -> TransferOut:
    tr = db.scalar(select(StockTransfer).where(StockTransfer.id == transfer_id).with_for_update())
    if tr is None:
        raise AppError(404, "NOT_FOUND", "Stock transfer not found")
    _assert_source_manager_or_admin(actor, tr.source_warehouse_id)
    if tr.status not in {TransferStatus.REQUESTED, TransferStatus.APPROVED}:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Cannot reject transfer in status {tr.status.value}",
        )
    tr.status = TransferStatus.REJECTED
    db.commit()
    return serialize_transfer(_load_transfer_full(db, tr.id))


def cancel_transfer(
    db: Session,
    transfer_id: UUID,
    actor: User,
) -> TransferOut:
    tr = db.scalar(select(StockTransfer).where(StockTransfer.id == transfer_id).with_for_update())
    if tr is None:
        raise AppError(404, "NOT_FOUND", "Stock transfer not found")
    if actor.role != UserRole.ADMIN and tr.requested_by != actor.id:
        raise AppError(
            403,
            "FORBIDDEN",
            "Only the transfer requester or an admin can cancel this transfer",
        )
    if tr.status not in {TransferStatus.REQUESTED, TransferStatus.APPROVED}:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Cannot cancel transfer in status {tr.status.value}",
            details={"from": tr.status.value, "to": TransferStatus.CANCELLED.value},
        )
    tr.status = TransferStatus.CANCELLED
    db.commit()
    return serialize_transfer(_load_transfer_full(db, tr.id))
