import secrets
from collections import defaultdict
from decimal import Decimal
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.domain.order_status import INACTIVE_SUB_ORDER_STATUSES, derive_order_status
from app.domain.pricing import (
    antigaspi_active,
    compute_line_pricing,
    compute_order_totals,
    compute_sub_order_totals,
    format_money,
    generate_delivery_code,
)
from app.domain.quantities import format_quantity
from app.domain.state_machine import allowed_transitions, check_transition
from app.models.base import utcnow
from app.models.catalog import Product
from app.models.enums import (
    MovementType,
    OrderStatus,
    ReferenceType,
    SubOrderStatus,
    UserRole,
)
from app.models.identity import Address, User, Warehouse
from app.models.inventory import WarehouseInventory
from app.models.orders import (
    Order,
    OrderItem,
    OrderRating,
    SubOrder,
    SubOrderStatusHistory,
)
from app.models.shopping import Cart, CartItem
from app.schemas.common import PaginationEnvelope, to_iso_utc
from app.schemas.orders import (
    AssignAgentResponse,
    CheckoutRequest,
    CheckoutResponse,
    DeliveryAgentAssignedBrief,
    DeliveryAgentBrief,
    OrderItemOut,
    OrderOut,
    OrderRatingCreate,
    OrderRatingOut,
    SubOrderOut,
    SubOrderSupplierBrief,
    SupplierDashboardOut,
    SupplierSubOrderCustomerBrief,
    SupplierSubOrderOut,
    TransitionRequest,
    TransitionResponse,
    WarehouseAgentOut,
    WarehouseOrderCustomerBrief,
    WarehouseOrderOut,
)
from app.services.catalog_service import resolve_local_warehouse
from app.services.inventory_service import (
    apply_inventory_movement,
    get_or_create_inventory,
)
from app.services.notification_service import create_notification
from app.services.settings_service import get_antigaspi_params, get_delivery_fee


def _generate_order_number() -> str:
    now = utcnow()
    suffix = secrets.token_hex(3).upper()
    return f"PL-{now.strftime('%Y%m%d')}-{suffix}"


def _serialize_order_item(item: OrderItem) -> OrderItemOut:
    unit = item.unit_type.value
    return OrderItemOut(
        product_id=item.product_id,
        product_name_fr=item.product_name_fr,
        unit_type=item.unit_type,
        quantity=format_quantity(item.quantity, unit),
        unit_price=format_money(item.unit_price),
        discount_pct=format_money(item.discount_pct),
        discount_applied=format_money(item.discount_applied),
        line_total=format_money(item.line_total),
        is_antigaspi=item.is_antigaspi,
    )


def _is_actor_authorized_for_sub_order(user: User, sub_order: SubOrder, order: Order) -> bool:
    if user.role == UserRole.ADMIN:
        return True
    if user.role == UserRole.CUSTOMER:
        return order.customer_id == user.id
    if user.role == UserRole.SUPPLIER:
        return sub_order.supplier_id == user.id
    if user.role == UserRole.LOCAL_MGR:
        return order.local_warehouse_id == user.assigned_warehouse_id
    if user.role == UserRole.DELIVERY_AGENT:
        return order.delivery_agent_id == user.id
    return False


def _all_active_sub_orders_ready(order: Order) -> bool:
    active = [so for so in order.sub_orders if so.status.value not in INACTIVE_SUB_ORDER_STATUSES]
    return bool(active) and all(so.status == SubOrderStatus.READY for so in active)


def serialize_sub_order(
    sub_order: SubOrder,
    order: Order,
    viewer: User,
) -> SubOrderOut:
    sp = sub_order.supplier.supplier_profile if sub_order.supplier else None
    is_auth = _is_actor_authorized_for_sub_order(viewer, sub_order, order)
    transitions = allowed_transitions(
        current_status=sub_order.status.value,
        actor_role=viewer.role.value,
        is_authorized_for_resource=is_auth,
        all_active_ready=_all_active_sub_orders_ready(order),
        has_assigned_agent=order.delivery_agent_id is not None,
    )
    return SubOrderOut(
        id=sub_order.id,
        sub_order_number=sub_order.sub_order_number,
        supplier=SubOrderSupplierBrief(
            id=sub_order.supplier_id,
            farm_name_fr=sp.farm_name_fr if sp else sub_order.supplier.full_name,
        ),
        status=sub_order.status,
        subtotal_dzd=format_money(sub_order.subtotal_dzd),
        discount_total_dzd=format_money(sub_order.discount_total_dzd),
        total_dzd=format_money(sub_order.total_dzd),
        confirmed_at=to_iso_utc(sub_order.confirmed_at),
        ready_at=to_iso_utc(sub_order.ready_at),
        delivered_at=to_iso_utc(sub_order.delivered_at),
        rejection_reason=sub_order.rejection_reason,
        allowed_transitions=[SubOrderStatus(t) for t in transitions],
        items=[_serialize_order_item(i) for i in sub_order.items],
    )


def serialize_order(order: Order, viewer: User) -> OrderOut:
    agent_brief = None
    if order.delivery_agent is not None:
        agent_brief = DeliveryAgentBrief(
            full_name=order.delivery_agent.full_name,
            phone=order.delivery_agent.phone,
        )
    # Delivery code is shown to the owning customer and ADMIN only (never to delivery agents)
    show_code = viewer.role == UserRole.ADMIN or (
        viewer.role == UserRole.CUSTOMER and order.customer_id == viewer.id
    )
    return OrderOut(
        id=order.id,
        order_number=order.order_number,
        status=order.status,
        subtotal_dzd=format_money(order.subtotal_dzd),
        discount_total_dzd=format_money(order.discount_total_dzd),
        delivery_fee_dzd=format_money(order.delivery_fee_dzd),
        total_dzd=format_money(order.total_dzd),
        payment_method=order.payment_method,
        delivery_address=order.delivery_address,
        delivery_phone=order.delivery_phone,
        customer_note=order.customer_note,
        delivery_code=order.delivery_code if show_code else None,
        delivery_agent=agent_brief,
        created_at=to_iso_utc(order.created_at) or "",
        delivered_at=to_iso_utc(order.delivered_at),
        sub_orders=[serialize_sub_order(so, order, viewer) for so in order.sub_orders],
    )


def _load_order_full(db: Session, order_id: UUID) -> Order:
    order = db.scalar(
        select(Order)
        .options(
            selectinload(Order.delivery_agent),
            selectinload(Order.customer),
            selectinload(Order.sub_orders)
            .selectinload(SubOrder.supplier)
            .selectinload(User.supplier_profile),
            selectinload(Order.sub_orders).selectinload(SubOrder.items),
        )
        .where(Order.id == order_id)
    )
    if order is None:
        raise AppError(404, "NOT_FOUND", "Order not found")
    return order


def checkout_cart(
    db: Session,
    customer: User,
    payload: CheckoutRequest,
    idempotency_key: str,
) -> tuple[CheckoutResponse, bool]:
    """Creates an Order + split SubOrders atomically.
    Returns (CheckoutResponse, created: bool) so the route returns 201 or 200 on idempotent replay.
    """
    key = idempotency_key.strip()
    if not key or len(key) > 64:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "Idempotency-Key header is required (1-64 chars)",
        )

    existing_order = db.scalar(
        select(Order).where(
            Order.customer_id == customer.id,
            Order.idempotency_key == key,
        )
    )
    if existing_order is not None:
        loaded = _load_order_full(db, existing_order.id)
        dto = serialize_order(loaded, customer)
        return CheckoutResponse(order=dto, sub_orders=dto.sub_orders), False

    cart = db.scalar(
        select(Cart)
        .options(selectinload(Cart.items).selectinload(CartItem.product))
        .where(Cart.customer_id == customer.id)
    )
    if cart is None or not cart.items:
        raise AppError(409, "CART_EMPTY", "Cart is empty")

    # Resolve delivery address, phone, and wilaya
    address_id: UUID | None = None
    if payload.address_id is not None:
        addr = db.scalar(
            select(Address).where(
                Address.id == payload.address_id,
                Address.customer_id == customer.id,
            )
        )
        if addr is None:
            raise AppError(404, "NOT_FOUND", "Address not found")
        address_id = addr.id
        delivery_address = addr.address
        delivery_phone = addr.phone
        wilaya_code = addr.wilaya_code
    else:
        if not payload.delivery_address or not payload.delivery_phone:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "Either address_id or both delivery_address and delivery_phone are required",
            )
        if cart.wilaya_code is None:
            raise AppError(
                422,
                "VALIDATION_ERROR",
                "Cart wilaya_code is not set; select a wilaya or saved address",
            )
        delivery_address = payload.delivery_address.strip()
        delivery_phone = payload.delivery_phone.strip()
        wilaya_code = cart.wilaya_code

    local_wh = resolve_local_warehouse(db, wilaya_code)
    if local_wh is None:
        raise AppError(
            422,
            "WILAYA_NOT_SERVED",
            f"Wilaya {wilaya_code} is not currently served",
        )

    # Sort items by product_id to prevent deadlocks during SELECT FOR UPDATE
    sorted_items = sorted(cart.items, key=lambda ci: str(ci.product_id))
    product_ids = [ci.product_id for ci in sorted_items]

    invs = db.scalars(
        select(WarehouseInventory)
        .where(
            WarehouseInventory.warehouse_id == local_wh.id,
            WarehouseInventory.product_id.in_(product_ids),
        )
        .order_by(WarehouseInventory.product_id.asc())
        .with_for_update()
    ).all()
    inv_map = {inv.product_id: inv for inv in invs}

    insufficient: list[dict[str, str]] = []
    for ci in sorted_items:
        p = ci.product
        inv = inv_map.get(p.id)
        avail = inv.available_qty if inv is not None else Decimal("0.000")
        if not p.is_active or avail < ci.quantity:
            insufficient.append(
                {
                    "product_id": str(p.id),
                    "requested": format_quantity(ci.quantity, p.unit_type.value),
                    "available": format_quantity(avail, p.unit_type.value),
                }
            )
    if insufficient:
        raise AppError(
            409,
            "INSUFFICIENT_STOCK",
            "One or more cart items do not have sufficient stock",
            details=insufficient,
        )

    hours, discount_pct = get_antigaspi_params(db)
    delivery_fee = get_delivery_fee(db)
    now = utcnow()

    # Group cart items by supplier_id
    by_supplier: dict[UUID, list[tuple[CartItem, WarehouseInventory]]] = defaultdict(list)
    for ci in sorted_items:
        by_supplier[ci.product.supplier_id].append((ci, inv_map[ci.product_id]))

    order_number = _generate_order_number()
    sub_order_records: list[
        tuple[SubOrder, list[OrderItem], list[tuple[CartItem, WarehouseInventory]]]
    ] = []
    sub_totals_list = []

    for idx, (supplier_id, sup_items) in enumerate(
        sorted(by_supplier.items(), key=lambda kv: str(kv[0])), start=1
    ):
        line_pricings = []
        order_items_to_create: list[OrderItem] = []
        for ci, inv in sup_items:
            p = ci.product
            is_ag = antigaspi_active(
                is_fresh=p.is_fresh,
                harvested_at=inv.harvested_at,
                available_qty=inv.available_qty,
                threshold=p.antigaspi_stock_threshold,
                now=now,
                hours=hours,
            )
            lp = compute_line_pricing(p.base_price_dzd, ci.quantity, is_ag, discount_pct)
            line_pricings.append(lp)
            order_items_to_create.append(
                OrderItem(
                    product_id=p.id,
                    product_name_fr=p.name_fr,
                    unit_type=p.unit_type,
                    is_antigaspi=lp.is_antigaspi,
                    quantity=ci.quantity,
                    unit_price=lp.unit_price,
                    discount_pct=lp.discount_pct,
                    discount_applied=lp.discount_applied,
                    line_total=lp.line_total,
                )
            )
        so_totals = compute_sub_order_totals(line_pricings)
        sub_totals_list.append(so_totals)
        sub_order = SubOrder(
            sub_order_number=f"{order_number}-S{idx}",
            supplier_id=supplier_id,
            status=SubOrderStatus.PENDING,
            subtotal_dzd=so_totals.subtotal_dzd,
            discount_total_dzd=so_totals.discount_total_dzd,
            total_dzd=so_totals.total_dzd,
        )
        sub_order_records.append((sub_order, order_items_to_create, sup_items))

    order_totals = compute_order_totals(sub_totals_list, delivery_fee)
    order = Order(
        order_number=order_number,
        customer_id=customer.id,
        wilaya_code=wilaya_code,
        local_warehouse_id=local_wh.id,
        address_id=address_id,
        status=OrderStatus.PENDING,
        subtotal_dzd=order_totals.subtotal_dzd,
        discount_total_dzd=order_totals.discount_total_dzd,
        delivery_fee_dzd=order_totals.delivery_fee_dzd,
        total_dzd=order_totals.total_dzd,
        payment_method=payload.payment_method,
        delivery_address=delivery_address,
        delivery_phone=delivery_phone,
        customer_note=payload.customer_note,
        idempotency_key=key,
        delivery_code=generate_delivery_code(),
    )
    db.add(order)
    db.flush()

    for sub_order, oi_list, sup_items in sub_order_records:
        sub_order.order_id = order.id
        db.add(sub_order)
        db.flush()

        for oi in oi_list:
            oi.order_id = order.id
            oi.sub_order_id = sub_order.id
            db.add(oi)

        db.add(
            SubOrderStatusHistory(
                sub_order_id=sub_order.id,
                from_status=None,
                to_status=SubOrderStatus.PENDING,
                actor_id=customer.id,
                reason="Order placed",
            )
        )

        # Atomic stock reservation
        for ci, inv in sup_items:
            apply_inventory_movement(
                db=db,
                inv=inv,
                movement_type=MovementType.RESERVE,
                qty_delta=-ci.quantity,
                reserved_delta=ci.quantity,
                reference_type=ReferenceType.SUB_ORDER,
                reference_id=sub_order.id,
                actor_id=customer.id,
                note=f"Reserved for {sub_order.sub_order_number}",
                product_name_fr=ci.product.name_fr,
            )

        create_notification(
            db=db,
            user_id=sub_order.supplier_id,
            notif_type="NEW_SUB_ORDER",
            title=f"Nouvelle commande {sub_order.sub_order_number}",
            body=f"Montant total: {format_money(sub_order.total_dzd)} DZD",
            reference_type=ReferenceType.SUB_ORDER,
            reference_id=sub_order.id,
        )

    # Clear cart items after successful checkout
    db.execute(delete(CartItem).where(CartItem.cart_id == cart.id))
    cart.updated_at = now
    db.commit()

    loaded = _load_order_full(db, order.id)
    dto = serialize_order(loaded, customer)
    return CheckoutResponse(order=dto, sub_orders=dto.sub_orders), True


def list_customer_orders(
    db: Session,
    customer: User,
    status: OrderStatus | None,
    page: int,
    page_size: int,
) -> PaginationEnvelope[OrderOut]:
    stmt = (
        select(Order)
        .options(
            selectinload(Order.delivery_agent),
            selectinload(Order.sub_orders)
            .selectinload(SubOrder.supplier)
            .selectinload(User.supplier_profile),
            selectinload(Order.sub_orders).selectinload(SubOrder.items),
        )
        .where(Order.customer_id == customer.id)
    )
    if status is not None:
        stmt = stmt.where(Order.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(Order.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return PaginationEnvelope(
        items=[serialize_order(o, customer) for o in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def _can_view_order(db: Session, order: Order, viewer: User) -> bool:
    """Deny by default: each role must be explicitly allowed to read an order."""
    if viewer.role == UserRole.ADMIN:
        return True
    if viewer.role == UserRole.CUSTOMER:
        return order.customer_id == viewer.id
    if viewer.role == UserRole.SUPPLIER:
        return any(so.supplier_id == viewer.id for so in order.sub_orders)
    if viewer.role == UserRole.DELIVERY_AGENT:
        return order.delivery_agent_id == viewer.id
    if viewer.assigned_warehouse_id is None:
        return False
    if viewer.role == UserRole.LOCAL_MGR:
        return order.local_warehouse_id == viewer.assigned_warehouse_id
    if viewer.role == UserRole.REGIONAL_MGR:
        # Only orders served by a local warehouse attached to the manager's RDC
        local = db.get(Warehouse, order.local_warehouse_id)
        return local is not None and local.parent_rdc_id == viewer.assigned_warehouse_id
    return False


def get_order_detail(db: Session, order_id: UUID, viewer: User) -> OrderOut:
    order = _load_order_full(db, order_id)
    if not _can_view_order(db, order, viewer):
        raise AppError(404, "NOT_FOUND", "Order not found")
    return serialize_order(order, viewer)


def recompute_parent_order_status(order: Order) -> OrderStatus:
    derived = derive_order_status([so.status.value for so in order.sub_orders])
    order.status = OrderStatus(derived)
    order.updated_at = utcnow()
    if order.status == OrderStatus.DELIVERED and order.delivered_at is None:
        order.delivered_at = order.updated_at
    return order.status


def transition_sub_order(
    db: Session,
    sub_order_id: UUID,
    actor: User,
    payload: TransitionRequest,
) -> TransitionResponse:
    sub_order = db.scalar(
        select(SubOrder)
        .options(selectinload(SubOrder.items))
        .where(SubOrder.id == sub_order_id)
        .with_for_update()
    )
    if sub_order is None:
        raise AppError(404, "NOT_FOUND", "Sub-order not found")

    order = _load_order_full(db, sub_order.order_id)
    is_auth = _is_actor_authorized_for_sub_order(actor, sub_order, order)
    check = check_transition(
        from_status=sub_order.status.value,
        to_status=payload.to_status.value,
        actor_role=actor.role.value,
        is_authorized_for_resource=is_auth,
    )
    if not check.allowed:
        raise AppError(
            status_code=check.http_status or 409,
            code=check.error_code or "ILLEGAL_TRANSITION",
            message=check.message or "Transition not allowed",
        )

    from_status = sub_order.status
    to_status = payload.to_status
    now = utcnow()

    if to_status == SubOrderStatus.OUT_FOR_DELIVERY:
        if order.delivery_agent_id is None:
            raise AppError(409, "STATE_CONFLICT", "No delivery agent assigned to order")
        if not _all_active_sub_orders_ready(order):
            raise AppError(
                409,
                "STATE_CONFLICT",
                "All active sub-orders must be READY before starting delivery",
            )

    if to_status == SubOrderStatus.DELIVERED:
        if (
            not payload.delivery_code
            or payload.delivery_code.strip().upper() != order.delivery_code
        ):
            raise AppError(422, "INVALID_DELIVERY_CODE", "Invalid delivery confirmation code")

    # Apply inventory side-effects
    if to_status in {SubOrderStatus.REJECTED, SubOrderStatus.CANCELLED}:
        for item in sorted(sub_order.items, key=lambda i: str(i.product_id)):
            inv = get_or_create_inventory(db, order.local_warehouse_id, item.product_id, lock=True)
            apply_inventory_movement(
                db=db,
                inv=inv,
                movement_type=MovementType.RELEASE,
                qty_delta=item.quantity,
                reserved_delta=-item.quantity,
                reference_type=ReferenceType.SUB_ORDER,
                reference_id=sub_order.id,
                actor_id=actor.id,
                note=f"Released from {sub_order.sub_order_number} ({to_status.value})",
                product_name_fr=item.product_name_fr,
            )
        if to_status == SubOrderStatus.REJECTED:
            sub_order.rejection_reason = payload.reason

    elif to_status == SubOrderStatus.DELIVERED:
        for item in sorted(sub_order.items, key=lambda i: str(i.product_id)):
            inv = get_or_create_inventory(db, order.local_warehouse_id, item.product_id, lock=True)
            apply_inventory_movement(
                db=db,
                inv=inv,
                movement_type=MovementType.SALE_OUT,
                qty_delta=Decimal("0.000"),
                reserved_delta=-item.quantity,
                reference_type=ReferenceType.SUB_ORDER,
                reference_id=sub_order.id,
                actor_id=actor.id,
                note=f"Sold via {sub_order.sub_order_number}",
                product_name_fr=item.product_name_fr,
            )

    sub_order.status = to_status
    sub_order.updated_at = now
    if to_status == SubOrderStatus.CONFIRMED:
        sub_order.confirmed_at = now
    elif to_status == SubOrderStatus.READY:
        sub_order.ready_at = now
    elif to_status == SubOrderStatus.DELIVERED:
        sub_order.delivered_at = now

    db.add(
        SubOrderStatusHistory(
            sub_order_id=sub_order.id,
            from_status=from_status,
            to_status=to_status,
            actor_id=actor.id,
            reason=payload.reason,
        )
    )

    # Sync parent order status
    for so in order.sub_orders:
        if so.id == sub_order.id:
            so.status = to_status
            so.confirmed_at = sub_order.confirmed_at
            so.ready_at = sub_order.ready_at
            so.delivered_at = sub_order.delivered_at
            so.rejection_reason = sub_order.rejection_reason
    new_order_status = recompute_parent_order_status(order)

    create_notification(
        db=db,
        user_id=order.customer_id,
        notif_type=f"SUB_ORDER_{to_status.value}",
        title=f"Commande {order.order_number}: {to_status.value}",
        body=f"Sous-commande {sub_order.sub_order_number} passee a {to_status.value}.",
        reference_type=ReferenceType.ORDER,
        reference_id=order.id,
    )

    db.commit()
    reloaded = _load_order_full(db, order.id)
    reloaded_so = next(so for so in reloaded.sub_orders if so.id == sub_order.id)
    return TransitionResponse(
        sub_order=serialize_sub_order(reloaded_so, reloaded, actor),
        order_status=new_order_status,
    )


def rate_order(
    db: Session, order_id: UUID, customer: User, payload: OrderRatingCreate
) -> OrderRatingOut:
    order = db.get(Order, order_id)
    if order is None:
        raise AppError(404, "NOT_FOUND", "Order not found")
    if order.customer_id != customer.id:
        raise AppError(403, "FORBIDDEN", "You can only rate your own orders")
    if order.status != OrderStatus.DELIVERED:
        raise AppError(409, "STATE_CONFLICT", "Only DELIVERED orders can be rated")
    existing = db.scalar(select(OrderRating).where(OrderRating.order_id == order_id))
    if existing is not None:
        raise AppError(409, "DUPLICATE", "Order has already been rated")

    rating = OrderRating(
        order_id=order.id,
        customer_id=customer.id,
        stars=payload.stars,
        comment=payload.comment,
    )
    db.add(rating)
    db.commit()
    db.refresh(rating)
    return OrderRatingOut(
        id=rating.id,
        order_id=rating.order_id,
        stars=rating.stars,
        comment=rating.comment,
        created_at=to_iso_utc(rating.created_at) or "",
    )


def get_supplier_dashboard(db: Session, supplier: User) -> SupplierDashboardOut:
    counts = dict(
        db.execute(
            select(SubOrder.status, func.count())
            .where(SubOrder.supplier_id == supplier.id)
            .group_by(SubOrder.status)
        ).all()
    )
    sub_orders_summary = {
        "pending": counts.get(SubOrderStatus.PENDING, 0),
        "confirmed": counts.get(SubOrderStatus.CONFIRMED, 0),
        "preparing": counts.get(SubOrderStatus.PREPARING, 0),
        "ready": counts.get(SubOrderStatus.READY, 0),
        "delivered": counts.get(SubOrderStatus.DELIVERED, 0),
        "rejected": counts.get(SubOrderStatus.REJECTED, 0),
        "cancelled": counts.get(SubOrderStatus.CANCELLED, 0),
    }
    products_total = (
        db.scalar(
            select(func.count()).select_from(Product).where(Product.supplier_id == supplier.id)
        )
        or 0
    )
    products_active = (
        db.scalar(
            select(func.count())
            .select_from(Product)
            .where(Product.supplier_id == supplier.id, Product.is_active.is_(True))
        )
        or 0
    )
    revenue = db.scalar(
        select(func.coalesce(func.sum(SubOrder.total_dzd), Decimal("0.00"))).where(
            SubOrder.supplier_id == supplier.id,
            SubOrder.status == SubOrderStatus.DELIVERED,
        )
    ) or Decimal("0.00")

    is_verified = supplier.supplier_profile.is_verified if supplier.supplier_profile else False
    return SupplierDashboardOut(
        sub_orders=sub_orders_summary,
        products_total=products_total,
        products_active=products_active,
        revenue_delivered_dzd=format_money(revenue),
        is_verified=is_verified,
    )


def list_supplier_sub_orders(
    db: Session,
    supplier: User,
    status: SubOrderStatus | None,
    page: int,
    page_size: int,
) -> PaginationEnvelope[SupplierSubOrderOut]:
    stmt = (
        select(SubOrder)
        .options(
            selectinload(SubOrder.order).selectinload(Order.customer),
            selectinload(SubOrder.order).selectinload(Order.sub_orders),
            selectinload(SubOrder.items),
        )
        .where(SubOrder.supplier_id == supplier.id)
    )
    if status is not None:
        stmt = stmt.where(SubOrder.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(SubOrder.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()

    items: list[SupplierSubOrderOut] = []
    for so in rows:
        transitions = allowed_transitions(
            current_status=so.status.value,
            actor_role=supplier.role.value,
            is_authorized_for_resource=True,
        )
        items.append(
            SupplierSubOrderOut(
                id=so.id,
                sub_order_number=so.sub_order_number,
                status=so.status,
                created_at=to_iso_utc(so.created_at) or "",
                customer=SupplierSubOrderCustomerBrief(full_name=so.order.customer.full_name),
                items=[_serialize_order_item(i) for i in so.items],
                total_dzd=format_money(so.total_dzd),
                allowed_transitions=[SubOrderStatus(t) for t in transitions],
            )
        )
    return PaginationEnvelope(items=items, page=page, page_size=page_size, total=total)


def list_warehouse_orders(
    db: Session,
    manager: User,
    status: OrderStatus | None,
    unassigned: bool | None,
    page: int,
    page_size: int,
) -> PaginationEnvelope[WarehouseOrderOut]:
    stmt = select(Order).options(
        selectinload(Order.customer),
        selectinload(Order.delivery_agent),
        selectinload(Order.sub_orders)
        .selectinload(SubOrder.supplier)
        .selectinload(User.supplier_profile),
        selectinload(Order.sub_orders).selectinload(SubOrder.items),
    )
    if manager.role == UserRole.LOCAL_MGR:
        if manager.assigned_warehouse_id is None:
            raise AppError(403, "FORBIDDEN", "No warehouse assigned")
        stmt = stmt.where(Order.local_warehouse_id == manager.assigned_warehouse_id)
    if status is not None:
        stmt = stmt.where(Order.status == status)
    if unassigned is True:
        stmt = stmt.where(Order.delivery_agent_id.is_(None))
    elif unassigned is False:
        stmt = stmt.where(Order.delivery_agent_id.is_not(None))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(Order.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()

    items: list[WarehouseOrderOut] = []
    for o in rows:
        agent_brief = (
            DeliveryAgentAssignedBrief(
                id=o.delivery_agent.id,
                full_name=o.delivery_agent.full_name,
                phone=o.delivery_agent.phone,
            )
            if o.delivery_agent is not None
            else None
        )
        items.append(
            WarehouseOrderOut(
                id=o.id,
                order_number=o.order_number,
                status=o.status,
                customer=WarehouseOrderCustomerBrief(
                    full_name=o.customer.full_name,
                    phone=o.customer.phone,
                ),
                total_dzd=format_money(o.total_dzd),
                delivery_address=o.delivery_address,
                delivery_agent=agent_brief,
                sub_orders=[serialize_sub_order(so, o, manager) for so in o.sub_orders],
            )
        )
    return PaginationEnvelope(items=items, page=page, page_size=page_size, total=total)


def list_warehouse_agents(
    db: Session, manager: User, available: bool | None = None
) -> list[WarehouseAgentOut]:
    stmt = select(User).where(User.role == UserRole.DELIVERY_AGENT, User.is_active.is_(True))
    if manager.role == UserRole.LOCAL_MGR:
        if manager.assigned_warehouse_id is None:
            raise AppError(403, "FORBIDDEN", "No warehouse assigned")
        stmt = stmt.where(User.assigned_warehouse_id == manager.assigned_warehouse_id)
    if available is not None:
        stmt = stmt.where(User.is_available.is_(available))

    agents = db.scalars(stmt.order_by(User.full_name.asc())).all()
    out: list[WarehouseAgentOut] = []
    for ag in agents:
        active_cnt = (
            db.scalar(
                select(func.count())
                .select_from(Order)
                .where(
                    Order.delivery_agent_id == ag.id,
                    Order.status.in_([OrderStatus.READY, OrderStatus.OUT_FOR_DELIVERY]),
                )
            )
            or 0
        )
        out.append(
            WarehouseAgentOut(
                id=ag.id,
                full_name=ag.full_name,
                phone=ag.phone,
                is_available=ag.is_available,
                active_deliveries=active_cnt,
            )
        )
    return out


def assign_delivery_agent(
    db: Session, order_id: UUID, agent_id: UUID, manager: User
) -> AssignAgentResponse:
    order = db.get(Order, order_id)
    if order is None:
        raise AppError(404, "NOT_FOUND", "Order not found")
    if (
        manager.role == UserRole.LOCAL_MGR
        and order.local_warehouse_id != manager.assigned_warehouse_id
    ):
        raise AppError(403, "FORBIDDEN", "Order belongs to another warehouse")
    if order.status in {OrderStatus.DELIVERED, OrderStatus.CANCELLED}:
        raise AppError(409, "STATE_CONFLICT", "Cannot assign agent to terminal order")

    agent = db.get(User, agent_id)
    if agent is None or agent.role != UserRole.DELIVERY_AGENT or not agent.is_active:
        raise AppError(404, "NOT_FOUND", "Delivery agent not found or inactive")
    if agent.assigned_warehouse_id != order.local_warehouse_id:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "Delivery agent must belong to the order's local warehouse",
        )
    if not agent.is_available:
        raise AppError(409, "STATE_CONFLICT", "Delivery agent is currently unavailable")

    order.delivery_agent_id = agent.id
    order.updated_at = utcnow()
    create_notification(
        db=db,
        user_id=agent.id,
        notif_type="DELIVERY_ASSIGNED",
        title=f"Livraison assignee: {order.order_number}",
        body=f"Adresse: {order.delivery_address}",
        reference_type=ReferenceType.ORDER,
        reference_id=order.id,
    )
    db.commit()
    return AssignAgentResponse(
        order_id=order.id,
        delivery_agent=DeliveryAgentAssignedBrief(
            id=agent.id, full_name=agent.full_name, phone=agent.phone
        ),
    )


def force_cancel_order(db: Session, order_id: UUID, admin: User, reason: str) -> OrderOut:
    order = _load_order_full(db, order_id)
    if order.status in {OrderStatus.DELIVERED, OrderStatus.CANCELLED}:
        raise AppError(409, "STATE_CONFLICT", "Order is already terminal")

    now = utcnow()
    for so in order.sub_orders:
        if so.status in {
            SubOrderStatus.REJECTED,
            SubOrderStatus.CANCELLED,
            SubOrderStatus.DELIVERED,
        }:
            continue
        prev = so.status
        for item in sorted(so.items, key=lambda i: str(i.product_id)):
            inv = get_or_create_inventory(db, order.local_warehouse_id, item.product_id, lock=True)
            apply_inventory_movement(
                db=db,
                inv=inv,
                movement_type=MovementType.RELEASE,
                qty_delta=item.quantity,
                reserved_delta=-item.quantity,
                reference_type=ReferenceType.SUB_ORDER,
                reference_id=so.id,
                actor_id=admin.id,
                note=f"Admin force-cancel: {reason}",
                product_name_fr=item.product_name_fr,
            )
        so.status = SubOrderStatus.CANCELLED
        so.updated_at = now
        db.add(
            SubOrderStatusHistory(
                sub_order_id=so.id,
                from_status=prev,
                to_status=SubOrderStatus.CANCELLED,
                actor_id=admin.id,
                reason=reason,
            )
        )

    order.status = OrderStatus.CANCELLED
    order.updated_at = now
    create_notification(
        db=db,
        user_id=order.customer_id,
        notif_type="ORDER_CANCELLED",
        title=f"Commande {order.order_number} annulee",
        body=reason,
        reference_type=ReferenceType.ORDER,
        reference_id=order.id,
    )
    db.commit()
    return serialize_order(_load_order_full(db, order.id), admin)
