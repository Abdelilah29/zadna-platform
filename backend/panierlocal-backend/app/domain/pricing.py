import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

MONEY_QUANT = Decimal("0.01")
HUNDRED = Decimal("100")
DELIVERY_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def quantize_money(value: Decimal) -> Decimal:
    return value.quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def format_money(value: Decimal) -> str:
    return f"{quantize_money(value):.2f}"


def antigaspi_active(
    is_fresh: bool,
    harvested_at: datetime | None,
    available_qty: Decimal,
    threshold: Decimal,
    now: datetime,
    hours: int,
) -> bool:
    if not is_fresh or harvested_at is None:
        return False
    return (now - harvested_at) > timedelta(hours=hours) and available_qty > threshold


def compute_effective_price(
    base_price: Decimal,
    is_antigaspi: bool,
    discount_pct: Decimal,
) -> Decimal:
    if not is_antigaspi:
        return quantize_money(base_price)
    factor = (HUNDRED - discount_pct) / HUNDRED
    return quantize_money(base_price * factor)


@dataclass(frozen=True)
class LinePricing:
    unit_price: Decimal
    quantity: Decimal
    is_antigaspi: bool
    discount_pct: Decimal
    gross: Decimal
    discount_applied: Decimal
    line_total: Decimal


def compute_line_pricing(
    unit_price: Decimal,
    quantity: Decimal,
    is_antigaspi: bool,
    discount_pct: Decimal,
) -> LinePricing:
    base_unit = quantize_money(unit_price)
    gross = quantize_money(base_unit * quantity)
    applied_pct = quantize_money(discount_pct) if is_antigaspi else Decimal("0.00")
    discount_applied = (
        quantize_money(gross * applied_pct / HUNDRED) if is_antigaspi else Decimal("0.00")
    )
    line_total = quantize_money(gross - discount_applied)
    return LinePricing(
        unit_price=base_unit,
        quantity=quantity,
        is_antigaspi=is_antigaspi,
        discount_pct=applied_pct,
        gross=gross,
        discount_applied=discount_applied,
        line_total=line_total,
    )


@dataclass(frozen=True)
class SubOrderTotals:
    subtotal_dzd: Decimal
    discount_total_dzd: Decimal
    total_dzd: Decimal


def compute_sub_order_totals(lines: list[LinePricing]) -> SubOrderTotals:
    subtotal = quantize_money(sum((line.gross for line in lines), Decimal("0.00")))
    discount = quantize_money(sum((line.discount_applied for line in lines), Decimal("0.00")))
    total = quantize_money(subtotal - discount)
    return SubOrderTotals(
        subtotal_dzd=subtotal,
        discount_total_dzd=discount,
        total_dzd=total,
    )


@dataclass(frozen=True)
class OrderTotals:
    subtotal_dzd: Decimal
    discount_total_dzd: Decimal
    delivery_fee_dzd: Decimal
    total_dzd: Decimal


def compute_order_totals(
    sub_orders: list[SubOrderTotals],
    delivery_fee_dzd: Decimal,
) -> OrderTotals:
    subtotal = quantize_money(sum((so.subtotal_dzd for so in sub_orders), Decimal("0.00")))
    discount = quantize_money(sum((so.discount_total_dzd for so in sub_orders), Decimal("0.00")))
    fee = quantize_money(delivery_fee_dzd)
    total = quantize_money(subtotal - discount + fee)
    return OrderTotals(
        subtotal_dzd=subtotal,
        discount_total_dzd=discount,
        delivery_fee_dzd=fee,
        total_dzd=total,
    )


def generate_delivery_code(length: int = 6) -> str:
    return "".join(secrets.choice(DELIVERY_CODE_ALPHABET) for _ in range(length))
