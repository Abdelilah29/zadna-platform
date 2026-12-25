import secrets
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.domain.pricing import format_money
from app.domain.quantities import format_quantity
from app.models.base import utcnow
from app.models.catalog import Product
from app.models.enums import (
    MovementType,
    ReferenceType,
    SupplyOrigin,
    SupplyStatus,
    UserRole,
    WarehouseType,
)
from app.models.identity import User, Warehouse
from app.models.inventory import SupplyRequest
from app.schemas.common import PaginationEnvelope, to_iso_utc
from app.schemas.logistics import (
    InventoryWarehouseBrief,
    SupplyProductBrief,
    SupplyRequestCreate,
    SupplyRequestDispatch,
    SupplyRequestOut,
    SupplyRequestReceive,
    SupplyRequestReject,
    SupplySupplierBrief,
)
from app.services.inventory_service import (
    apply_inventory_movement,
    get_or_create_inventory,
)
from app.services.notification_service import create_notification


def generate_supply_number() -> str:
    now = utcnow()
    return f"SUP-{now.strftime('%Y%m%d')}-{secrets.token_hex(3).upper()}"


def _load_supply_full(db: Session, supply_id: UUID) -> SupplyRequest:
    sr = db.scalar(
        select(SupplyRequest)
        .options(
            selectinload(SupplyRequest.product),
            selectinload(SupplyRequest.supplier).selectinload(User.supplier_profile),
            selectinload(SupplyRequest.dest_warehouse),
        )
        .where(SupplyRequest.id == supply_id)
    )
    if sr is None:
        raise AppError(404, "NOT_FOUND", "Supply request not found")
    return sr


def serialize_supply_request(sr: SupplyRequest) -> SupplyRequestOut:
    unit = sr.product.unit_type.value
    sp = sr.supplier.supplier_profile
    return SupplyRequestOut(
        id=sr.id,
        request_number=sr.request_number,
        origin=sr.origin,
        status=sr.status,
        product=SupplyProductBrief(
            id=sr.product.id,
            name_fr=sr.product.name_fr,
            unit_type=sr.product.unit_type,
        ),
        supplier=SupplySupplierBrief(
            id=sr.supplier_id,
            farm_name_fr=sp.farm_name_fr if sp else sr.supplier.full_name,
        ),
        dest_warehouse=InventoryWarehouseBrief(
            id=sr.dest_warehouse.id,
            code=sr.dest_warehouse.code,
            name_fr=sr.dest_warehouse.name_fr,
        ),
        qty_requested=format_quantity(sr.qty_requested, unit),
        proposed_qty=(
            format_quantity(sr.proposed_qty, unit) if sr.proposed_qty is not None else None
        ),
        proposed_price_dzd=(
            format_money(sr.proposed_price_dzd) if sr.proposed_price_dzd is not None else None
        ),
        proposed_delivery_at=to_iso_utc(sr.proposed_delivery_at),
        qty_received=(
            format_quantity(sr.qty_received, unit) if sr.qty_received is not None else None
        ),
        quality_approved=sr.quality_approved,
        qa_note=sr.qa_note,
        harvested_at=to_iso_utc(sr.harvested_at),
        delivery_info=sr.delivery_info,
        quality_photo_url=sr.quality_photo_url,
        supplier_invoice_url=sr.supplier_invoice_url,
        created_at=to_iso_utc(sr.created_at) or "",
        approved_at=to_iso_utc(sr.approved_at),
        shipped_at=to_iso_utc(sr.shipped_at),
        received_at=to_iso_utc(sr.received_at),
    )


def list_supply_requests(
    db: Session,
    actor: User,
    status: SupplyStatus | None,
    origin: SupplyOrigin | None,
    page: int,
    page_size: int,
) -> PaginationEnvelope[SupplyRequestOut]:
    stmt = select(SupplyRequest).options(
        selectinload(SupplyRequest.product),
        selectinload(SupplyRequest.supplier).selectinload(User.supplier_profile),
        selectinload(SupplyRequest.dest_warehouse),
    )
    if actor.role == UserRole.SUPPLIER:
        stmt = stmt.where(SupplyRequest.supplier_id == actor.id)
    elif actor.role == UserRole.REGIONAL_MGR:
        if actor.assigned_warehouse_id is None:
            raise AppError(403, "FORBIDDEN", "No warehouse assigned")
        stmt = stmt.where(SupplyRequest.dest_warehouse_id == actor.assigned_warehouse_id)

    if status is not None:
        stmt = stmt.where(SupplyRequest.status == status)
    if origin is not None:
        stmt = stmt.where(SupplyRequest.origin == origin)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(SupplyRequest.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return PaginationEnvelope(
        items=[serialize_supply_request(r) for r in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def create_supply_request(
    db: Session, actor: User, payload: SupplyRequestCreate
) -> SupplyRequestOut:
    product = db.get(Product, payload.product_id)
    if product is None or not product.is_active:
        raise AppError(404, "NOT_FOUND", "Product not found or inactive")

    dest_wh = db.get(Warehouse, payload.dest_warehouse_id)
    if dest_wh is None or dest_wh.type != WarehouseType.REGIONAL_DC:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "dest_warehouse_id must reference a REGIONAL_DC warehouse",
        )

    if actor.role == UserRole.SUPPLIER:
        if product.supplier_id != actor.id:
            raise AppError(403, "FORBIDDEN", "You can only propose supply for your own products")
        origin = SupplyOrigin.SUPPLIER_PROPOSAL
        proposed_qty = payload.qty_requested
    elif actor.role == UserRole.REGIONAL_MGR:
        if actor.assigned_warehouse_id != dest_wh.id:
            raise AppError(403, "FORBIDDEN", "You can only request supply for your assigned RDC")
        origin = SupplyOrigin.MANUAL
        proposed_qty = None
    else:
        origin = SupplyOrigin.MANUAL
        proposed_qty = None

    sr = SupplyRequest(
        request_number=generate_supply_number(),
        origin=origin,
        supplier_id=product.supplier_id,
        product_id=product.id,
        dest_warehouse_id=dest_wh.id,
        qty_requested=payload.qty_requested,
        proposed_qty=proposed_qty,
        proposed_price_dzd=payload.proposed_price_dzd,
        proposed_delivery_at=payload.proposed_delivery_at,
        harvested_at=payload.harvested_at,
        delivery_info=payload.delivery_info,
        status=SupplyStatus.REQUESTED,
        requested_by=actor.id,
    )
    db.add(sr)
    db.flush()

    if origin == SupplyOrigin.MANUAL:
        create_notification(
            db=db,
            user_id=product.supplier_id,
            notif_type="SUPPLY_REQUESTED",
            title=f"Demande d'approvisionnement {sr.request_number}",
            body=f"{product.name_fr}: {payload.qty_requested} pour {dest_wh.name_fr}",
            reference_type=ReferenceType.SUPPLY_REQUEST,
            reference_id=sr.id,
        )

    db.commit()
    return serialize_supply_request(_load_supply_full(db, sr.id))


def _assert_rdc_or_admin(actor: User, dest_warehouse_id: UUID) -> None:
    if actor.role == UserRole.ADMIN:
        return
    if actor.role == UserRole.REGIONAL_MGR and actor.assigned_warehouse_id == dest_warehouse_id:
        return
    raise AppError(403, "FORBIDDEN", "Not authorized for this destination RDC")


def approve_supply_request(db: Session, supply_id: UUID, actor: User) -> SupplyRequestOut:
    sr = db.scalar(select(SupplyRequest).where(SupplyRequest.id == supply_id).with_for_update())
    if sr is None:
        raise AppError(404, "NOT_FOUND", "Supply request not found")
    if sr.status != SupplyStatus.REQUESTED:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Cannot approve supply request in status {sr.status.value}",
        )

    # Supplier proposals are approved by REGIONAL_MGR/ADMIN; RDC/auto requests are approved by SUPPLIER (or ADMIN)
    if sr.origin == SupplyOrigin.SUPPLIER_PROPOSAL:
        _assert_rdc_or_admin(actor, sr.dest_warehouse_id)
    else:
        if actor.role == UserRole.SUPPLIER and sr.supplier_id != actor.id:
            raise AppError(403, "FORBIDDEN", "Not your supply request")
        if actor.role == UserRole.REGIONAL_MGR:
            _assert_rdc_or_admin(actor, sr.dest_warehouse_id)

    now = utcnow()
    sr.status = SupplyStatus.APPROVED
    sr.approved_by = actor.id
    sr.approved_at = now
    sr.purchase_order_draft = {
        "request_number": sr.request_number,
        "approved_at": to_iso_utc(now),
        "qty": str(sr.qty_requested),
    }

    create_notification(
        db=db,
        user_id=sr.supplier_id,
        notif_type="SUPPLY_APPROVED",
        title=f"Approvisionnement approuve: {sr.request_number}",
        body="Vous pouvez expedier le lot vers le centre regional.",
        reference_type=ReferenceType.SUPPLY_REQUEST,
        reference_id=sr.id,
    )
    db.commit()
    return serialize_supply_request(_load_supply_full(db, sr.id))


def dispatch_supply_request(
    db: Session,
    supply_id: UUID,
    actor: User,
    payload: SupplyRequestDispatch,
) -> SupplyRequestOut:
    sr = db.scalar(select(SupplyRequest).where(SupplyRequest.id == supply_id).with_for_update())
    if sr is None:
        raise AppError(404, "NOT_FOUND", "Supply request not found")
    if actor.role == UserRole.SUPPLIER and sr.supplier_id != actor.id:
        raise AppError(403, "FORBIDDEN", "Not your supply request")
    if sr.status != SupplyStatus.APPROVED:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Supply request must be APPROVED before dispatch (currently {sr.status.value})",
        )

    inv = get_or_create_inventory(db, sr.dest_warehouse_id, sr.product_id, lock=True)
    inv.incoming_qty += sr.qty_requested

    sr.status = SupplyStatus.IN_TRANSIT
    sr.shipped_at = utcnow()
    if payload.delivery_info is not None:
        sr.delivery_info = payload.delivery_info
    if payload.supplier_invoice_url is not None:
        sr.supplier_invoice_url = payload.supplier_invoice_url

    db.commit()
    return serialize_supply_request(_load_supply_full(db, sr.id))


def reject_supply_request(
    db: Session,
    supply_id: UUID,
    actor: User,
    payload: SupplyRequestReject,
) -> SupplyRequestOut:
    sr = db.scalar(select(SupplyRequest).where(SupplyRequest.id == supply_id).with_for_update())
    if sr is None:
        raise AppError(404, "NOT_FOUND", "Supply request not found")
    if actor.role == UserRole.SUPPLIER and sr.supplier_id != actor.id:
        raise AppError(403, "FORBIDDEN", "Not your supply request")
    if actor.role == UserRole.REGIONAL_MGR:
        _assert_rdc_or_admin(actor, sr.dest_warehouse_id)

    if sr.status not in {SupplyStatus.REQUESTED, SupplyStatus.APPROVED}:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Cannot reject supply request in status {sr.status.value}",
        )
    sr.status = SupplyStatus.REJECTED
    sr.qa_note = payload.reason.strip()
    db.commit()
    return serialize_supply_request(_load_supply_full(db, sr.id))


def receive_supply_request(
    db: Session,
    supply_id: UUID,
    actor: User,
    payload: SupplyRequestReceive,
) -> SupplyRequestOut:
    sr = db.scalar(
        select(SupplyRequest)
        .options(selectinload(SupplyRequest.product))
        .where(SupplyRequest.id == supply_id)
        .with_for_update()
    )
    if sr is None:
        raise AppError(404, "NOT_FOUND", "Supply request not found")
    _assert_rdc_or_admin(actor, sr.dest_warehouse_id)
    if sr.status != SupplyStatus.IN_TRANSIT:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Supply request must be IN_TRANSIT to receive (currently {sr.status.value})",
        )

    inv = get_or_create_inventory(db, sr.dest_warehouse_id, sr.product_id, lock=True)
    # Decrement incoming_qty by the dispatched quantity (clamped at 0 for safety)
    inv.incoming_qty = max(Decimal("0.000"), inv.incoming_qty - sr.qty_requested)

    now = utcnow()
    sr.qty_received = payload.qty_received
    sr.quality_approved = payload.quality_approved
    sr.qa_note = payload.qa_note
    sr.quality_photo_url = payload.quality_photo_url
    sr.received_at = now

    if payload.quality_approved:
        sr.status = SupplyStatus.RECEIVED
        if payload.qty_received > 0:
            apply_inventory_movement(
                db=db,
                inv=inv,
                movement_type=MovementType.SUPPLY_IN,
                qty_delta=payload.qty_received,
                reserved_delta=Decimal("0.000"),
                reference_type=ReferenceType.SUPPLY_REQUEST,
                reference_id=sr.id,
                actor_id=actor.id,
                note=f"Received {sr.request_number}",
                incoming_harvested_at=sr.harvested_at or now,
                product_name_fr=sr.product.name_fr,
            )
    else:
        sr.status = SupplyStatus.REJECTED

    create_notification(
        db=db,
        user_id=sr.supplier_id,
        notif_type="SUPPLY_RECEIVED" if payload.quality_approved else "SUPPLY_QA_REJECTED",
        title=f"Reception {sr.request_number}: {sr.status.value}",
        body=payload.qa_note or f"Quantite recue: {payload.qty_received}",
        reference_type=ReferenceType.SUPPLY_REQUEST,
        reference_id=sr.id,
    )
    db.commit()
    return serialize_supply_request(_load_supply_full(db, sr.id))
