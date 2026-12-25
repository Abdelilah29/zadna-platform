from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.domain.order_status import INACTIVE_SUB_ORDER_STATUSES
from app.domain.pricing import format_money
from app.models.base import utcnow
from app.models.enums import (
    MovementType,
    OrderStatus,
    ReferenceType,
    SubOrderStatus,
)
from app.models.identity import User
from app.models.orders import Order, SubOrder, SubOrderStatusHistory
from app.schemas.common import to_iso_utc
from app.schemas.logistics import (
    DeliveryAssignedOut,
    DeliveryAvailabilityOut,
    DeliveryConfirmOut,
    DeliveryConfirmRequest,
    DeliveryCustomerBrief,
    DeliveryFailOut,
    DeliveryFailRequest,
    DeliveryStartOut,
    DeliverySummaryOut,
)
from app.services.inventory_service import (
    apply_inventory_movement,
    get_or_create_inventory,
)
from app.services.notification_service import create_notification


def list_assigned_deliveries(
    db: Session,
    agent: User,
    status: OrderStatus | None = None,
) -> list[DeliveryAssignedOut]:
    stmt = (
        select(Order)
        .options(
            selectinload(Order.customer),
            selectinload(Order.sub_orders).selectinload(SubOrder.items),
        )
        .where(Order.delivery_agent_id == agent.id)
    )
    if status is not None:
        stmt = stmt.where(Order.status == status)
    else:
        stmt = stmt.where(Order.status.in_([OrderStatus.READY, OrderStatus.OUT_FOR_DELIVERY]))

    rows = db.scalars(stmt.order_by(Order.created_at.asc())).all()
    out: list[DeliveryAssignedOut] = []
    for o in rows:
        items_count = sum(
            len(so.items)
            for so in o.sub_orders
            if so.status.value not in INACTIVE_SUB_ORDER_STATUSES
        )
        out.append(
            DeliveryAssignedOut(
                order_id=o.id,
                order_number=o.order_number,
                status=o.status,
                delivery_address=o.delivery_address,
                customer=DeliveryCustomerBrief(
                    full_name=o.customer.full_name,
                    phone=o.customer.phone,
                ),
                items_count=items_count,
                total_dzd=format_money(o.total_dzd),
                cod_amount_dzd=format_money(o.total_dzd),
                payment_method=o.payment_method,
            )
        )
    return out


def start_delivery(db: Session, order_id: UUID, agent: User) -> DeliveryStartOut:
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.sub_orders))
        .where(Order.id == order_id)
        .with_for_update()
    )
    if order is None:
        raise AppError(404, "NOT_FOUND", "Order not found")
    if order.delivery_agent_id != agent.id:
        raise AppError(403, "FORBIDDEN", "Order is not assigned to you")

    active_sos = [
        so for so in order.sub_orders if so.status.value not in INACTIVE_SUB_ORDER_STATUSES
    ]
    if not active_sos or not all(so.status == SubOrderStatus.READY for so in active_sos):
        raise AppError(
            409,
            "STATE_CONFLICT",
            "All active sub-orders must be READY before starting delivery",
        )

    now = utcnow()
    for so in active_sos:
        prev = so.status
        so.status = SubOrderStatus.OUT_FOR_DELIVERY
        so.updated_at = now
        db.add(
            SubOrderStatusHistory(
                sub_order_id=so.id,
                from_status=prev,
                to_status=SubOrderStatus.OUT_FOR_DELIVERY,
                actor_id=agent.id,
                reason="Delivery started",
            )
        )
    order.status = OrderStatus.OUT_FOR_DELIVERY
    order.delivery_failed = False
    order.delivery_fail_reason = None
    order.updated_at = now

    create_notification(
        db=db,
        user_id=order.customer_id,
        notif_type="OUT_FOR_DELIVERY",
        title=f"Commande {order.order_number} en cours de livraison",
        body=f"Livreur {agent.full_name} ({agent.phone}) est en route.",
        reference_type=ReferenceType.ORDER,
        reference_id=order.id,
    )
    db.commit()
    return DeliveryStartOut(order_id=order.id, status=order.status)


def confirm_delivery(
    db: Session,
    order_id: UUID,
    agent: User,
    payload: DeliveryConfirmRequest,
) -> DeliveryConfirmOut:
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.sub_orders).selectinload(SubOrder.items))
        .where(Order.id == order_id)
        .with_for_update()
    )
    if order is None:
        raise AppError(404, "NOT_FOUND", "Order not found")
    if order.delivery_agent_id != agent.id:
        raise AppError(403, "FORBIDDEN", "Order is not assigned to you")
    if order.status != OrderStatus.OUT_FOR_DELIVERY:
        raise AppError(
            409,
            "ILLEGAL_TRANSITION",
            f"Order must be OUT_FOR_DELIVERY to confirm delivery (currently {order.status.value})",
        )
    if payload.delivery_code.strip().upper() != order.delivery_code:
        raise AppError(422, "INVALID_DELIVERY_CODE", "Invalid delivery confirmation code")

    active_sos = [
        so for so in order.sub_orders if so.status.value not in INACTIVE_SUB_ORDER_STATUSES
    ]
    now = utcnow()
    for so in active_sos:
        prev = so.status
        for item in sorted(so.items, key=lambda i: str(i.product_id)):
            inv = get_or_create_inventory(db, order.local_warehouse_id, item.product_id, lock=True)
            apply_inventory_movement(
                db=db,
                inv=inv,
                movement_type=MovementType.SALE_OUT,
                qty_delta=Decimal("0.000"),
                reserved_delta=-item.quantity,
                reference_type=ReferenceType.SUB_ORDER,
                reference_id=so.id,
                actor_id=agent.id,
                note=f"Delivered {order.order_number}",
                product_name_fr=item.product_name_fr,
            )
        so.status = SubOrderStatus.DELIVERED
        so.delivered_at = now
        so.updated_at = now
        db.add(
            SubOrderStatusHistory(
                sub_order_id=so.id,
                from_status=prev,
                to_status=SubOrderStatus.DELIVERED,
                actor_id=agent.id,
                reason="Delivered with customer code",
            )
        )

    order.status = OrderStatus.DELIVERED
    order.delivered_at = now
    order.updated_at = now
    order.pod_photo_url = payload.pod_photo_url
    order.delivery_failed = False

    create_notification(
        db=db,
        user_id=order.customer_id,
        notif_type="ORDER_DELIVERED",
        title=f"Commande {order.order_number} livree",
        body="Merci pour votre commande sur PanierLocal!",
        reference_type=ReferenceType.ORDER,
        reference_id=order.id,
    )
    db.commit()
    return DeliveryConfirmOut(
        order_id=order.id,
        status=order.status,
        delivered_at=to_iso_utc(now) or "",
    )


def fail_delivery(
    db: Session,
    order_id: UUID,
    agent: User,
    payload: DeliveryFailRequest,
) -> DeliveryFailOut:
    order = db.get(Order, order_id)
    if order is None:
        raise AppError(404, "NOT_FOUND", "Order not found")
    if order.delivery_agent_id != agent.id:
        raise AppError(403, "FORBIDDEN", "Order is not assigned to you")
    if order.status != OrderStatus.OUT_FOR_DELIVERY:
        raise AppError(409, "STATE_CONFLICT", "Only OUT_FOR_DELIVERY orders can be marked failed")
    order.delivery_failed = True
    order.delivery_fail_reason = payload.reason.strip()
    order.updated_at = utcnow()
    db.commit()
    return DeliveryFailOut(order_id=order.id, delivery_failed=True)


def set_agent_availability(db: Session, agent: User, is_available: bool) -> DeliveryAvailabilityOut:
    agent.is_available = is_available
    agent.updated_at = utcnow()
    db.commit()
    return DeliveryAvailabilityOut(is_available=agent.is_available)


def get_delivery_summary(db: Session, agent: User) -> DeliverySummaryOut:
    now = utcnow()
    start_of_day = datetime(now.year, now.month, now.day, tzinfo=UTC)

    assigned = (
        db.scalar(
            select(func.count())
            .select_from(Order)
            .where(
                Order.delivery_agent_id == agent.id,
                Order.status.in_([OrderStatus.READY, OrderStatus.OUT_FOR_DELIVERY]),
            )
        )
        or 0
    )
    completed_today = (
        db.scalar(
            select(func.count())
            .select_from(Order)
            .where(
                Order.delivery_agent_id == agent.id,
                Order.status == OrderStatus.DELIVERED,
                Order.delivered_at >= start_of_day,
            )
        )
        or 0
    )
    failed_today = (
        db.scalar(
            select(func.count())
            .select_from(Order)
            .where(
                Order.delivery_agent_id == agent.id,
                Order.delivery_failed.is_(True),
                Order.updated_at >= start_of_day,
            )
        )
        or 0
    )
    cod_total = db.scalar(
        select(func.coalesce(func.sum(Order.total_dzd), Decimal("0.00"))).where(
            Order.delivery_agent_id == agent.id,
            Order.status == OrderStatus.DELIVERED,
            Order.delivered_at >= start_of_day,
        )
    ) or Decimal("0.00")

    return DeliverySummaryOut(
        assigned=assigned,
        completed_today=completed_today,
        failed_today=failed_today,
        cod_total_dzd=format_money(cod_total),
    )
