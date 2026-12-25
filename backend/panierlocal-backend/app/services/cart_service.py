from decimal import Decimal
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.domain.pricing import compute_line_pricing, format_money, quantize_money
from app.domain.quantities import (
    QuantityValidationError,
    format_quantity,
    validate_quantity,
)
from app.models.base import utcnow
from app.models.catalog import Product
from app.models.identity import User, Wilaya
from app.models.inventory import WarehouseInventory
from app.models.shopping import Cart, CartItem
from app.schemas.shopping import CartItemOut, CartItemUpsertRequest, CartOut
from app.services.catalog_service import (
    build_product_catalog_dto,
    resolve_local_warehouse,
)
from app.services.settings_service import get_antigaspi_params, get_delivery_fee


def get_or_create_cart(db: Session, customer_id: UUID) -> Cart:
    cart = db.scalar(select(Cart).where(Cart.customer_id == customer_id))
    if cart is None:
        cart = Cart(customer_id=customer_id)
        db.add(cart)
        db.flush()
    return cart


def serialize_cart(db: Session, cart: Cart) -> CartOut:
    items_db = db.scalars(
        select(CartItem)
        .options(
            selectinload(CartItem.product).selectinload(Product.category),
            selectinload(CartItem.product).selectinload(Product.seasonal_produce),
            selectinload(CartItem.product)
            .selectinload(Product.supplier)
            .selectinload(User.supplier_profile),
        )
        .where(CartItem.cart_id == cart.id)
        .order_by(CartItem.added_at.asc())
    ).all()

    local_wh = (
        resolve_local_warehouse(db, cart.wilaya_code) if cart.wilaya_code is not None else None
    )
    rdc_id = local_wh.parent_rdc_id if local_wh is not None else None
    product_ids = [ci.product_id for ci in items_db]

    local_map: dict[UUID, WarehouseInventory] = {}
    rdc_map: dict[UUID, WarehouseInventory] = {}
    if local_wh is not None and product_ids:
        for inv in db.scalars(
            select(WarehouseInventory).where(
                WarehouseInventory.warehouse_id == local_wh.id,
                WarehouseInventory.product_id.in_(product_ids),
            )
        ).all():
            local_map[inv.product_id] = inv
    if rdc_id is not None and product_ids:
        for inv in db.scalars(
            select(WarehouseInventory).where(
                WarehouseInventory.warehouse_id == rdc_id,
                WarehouseInventory.product_id.in_(product_ids),
            )
        ).all():
            rdc_map[inv.product_id] = inv

    hours, discount_pct = get_antigaspi_params(db)
    delivery_fee = get_delivery_fee(db) if items_db else Decimal("0.00")
    now = utcnow()

    subtotal = Decimal("0.00")
    discount_total = Decimal("0.00")
    out_items: list[CartItemOut] = []

    for ci in items_db:
        p = ci.product
        local_inv = local_map.get(p.id)
        rdc_inv = rdc_map.get(p.id)
        local_avail = local_inv.available_qty if local_inv else Decimal("0.000")
        rdc_avail = rdc_inv.available_qty if rdc_inv else Decimal("0.000")

        prod_dto = build_product_catalog_dto(p, local_inv, rdc_avail, hours, discount_pct, now)
        pricing = compute_line_pricing(
            p.base_price_dzd, ci.quantity, prod_dto.antigaspi_active, discount_pct
        )
        subtotal = quantize_money(subtotal + pricing.gross)
        discount_total = quantize_money(discount_total + pricing.discount_applied)

        problem = None
        if not p.is_active or local_wh is None:
            problem = "UNAVAILABLE"
        elif local_avail < ci.quantity:
            problem = "INSUFFICIENT_STOCK"

        out_items.append(
            CartItemOut(
                product=prod_dto,
                quantity=format_quantity(ci.quantity, p.unit_type.value),
                unit_price=format_money(pricing.unit_price),
                effective_price_dzd=prod_dto.effective_price_dzd,
                line_total=format_money(pricing.line_total),
                is_antigaspi=pricing.is_antigaspi,
                problem=problem,  # type: ignore[arg-type]
            )
        )

    total = quantize_money(subtotal - discount_total + delivery_fee)
    return CartOut(
        id=cart.id,
        wilaya_code=cart.wilaya_code,
        items=out_items,
        subtotal_dzd=format_money(subtotal),
        discount_total_dzd=format_money(discount_total),
        delivery_fee_dzd=format_money(delivery_fee),
        total_dzd=format_money(total),
    )


def get_cart(db: Session, customer_id: UUID, wilaya_code: int | None = None) -> CartOut:
    cart = get_or_create_cart(db, customer_id)
    if wilaya_code is not None:
        if db.get(Wilaya, wilaya_code) is None:
            raise AppError(422, "VALIDATION_ERROR", "Unknown wilaya_code")
        cart.wilaya_code = wilaya_code
        cart.updated_at = utcnow()
    db.commit()
    return serialize_cart(db, cart)


def upsert_cart_item(db: Session, customer_id: UUID, payload: CartItemUpsertRequest) -> CartOut:
    product = db.get(Product, payload.product_id)
    if product is None or not product.is_active:
        raise AppError(404, "NOT_FOUND", "Product not found or inactive")

    try:
        validated_qty = validate_quantity(
            payload.quantity,
            product.unit_type.value,
            product.qty_step,
            product.min_order_qty,
        )
    except QuantityValidationError as exc:
        raise AppError(
            422,
            "INVALID_QUANTITY",
            exc.message,
            details=[{"field": "quantity", "message": exc.message}],
        ) from exc

    cart = get_or_create_cart(db, customer_id)
    if payload.wilaya_code is not None:
        if db.get(Wilaya, payload.wilaya_code) is None:
            raise AppError(422, "VALIDATION_ERROR", "Unknown wilaya_code")
        cart.wilaya_code = payload.wilaya_code
    cart.updated_at = utcnow()

    existing = db.scalar(
        select(CartItem).where(
            CartItem.cart_id == cart.id,
            CartItem.product_id == product.id,
        )
    )
    if existing is None:
        db.add(
            CartItem(
                cart_id=cart.id,
                product_id=product.id,
                quantity=validated_qty,
            )
        )
    else:
        existing.quantity = validated_qty

    db.commit()
    return serialize_cart(db, cart)


def remove_cart_item(db: Session, customer_id: UUID, product_id: UUID) -> CartOut:
    cart = get_or_create_cart(db, customer_id)
    db.execute(
        delete(CartItem).where(
            CartItem.cart_id == cart.id,
            CartItem.product_id == product_id,
        )
    )
    cart.updated_at = utcnow()
    db.commit()
    return serialize_cart(db, cart)


def clear_cart(db: Session, customer_id: UUID) -> None:
    cart = db.scalar(select(Cart).where(Cart.customer_id == customer_id))
    if cart is not None:
        db.execute(delete(CartItem).where(CartItem.cart_id == cart.id))
        cart.updated_at = utcnow()
        db.commit()
