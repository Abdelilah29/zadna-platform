from decimal import ROUND_HALF_UP, Decimal

QTY_QUANT = Decimal("0.001")


class QuantityValidationError(ValueError):
    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


def validate_quantity(
    quantity: Decimal,
    unit_type: str,
    qty_step: Decimal,
    min_order_qty: Decimal,
) -> Decimal:
    if quantity <= 0:
        raise QuantityValidationError("Quantity must be greater than zero")

    if unit_type == "UNIT":
        if quantity != quantity.to_integral_value():
            raise QuantityValidationError("UNIT products require integer quantities")
        if qty_step != qty_step.to_integral_value():
            raise QuantityValidationError("UNIT products require an integer qty_step")
        if quantity < min_order_qty:
            raise QuantityValidationError(
                f"Quantity must be at least {format_quantity(min_order_qty, unit_type)}"
            )
        if quantity % qty_step != 0:
            raise QuantityValidationError(
                f"Quantity must be a multiple of {format_quantity(qty_step, unit_type)}"
            )
        return quantity.quantize(Decimal("1"), rounding=ROUND_HALF_UP)

    if unit_type == "WEIGHT_KG":
        quantized = quantity.quantize(QTY_QUANT, rounding=ROUND_HALF_UP)
        if quantized != quantity:
            raise QuantityValidationError("WEIGHT_KG quantities allow at most 3 decimal places")
        if quantity < min_order_qty:
            raise QuantityValidationError(
                f"Quantity must be at least {format_quantity(min_order_qty, unit_type)}"
            )
        if quantity % qty_step != 0:
            raise QuantityValidationError(
                f"Quantity must be a multiple of {format_quantity(qty_step, unit_type)}"
            )
        return quantized

    raise QuantityValidationError(f"Unknown unit_type: {unit_type}")


def validate_product_step_rules(
    unit_type: str,
    qty_step: Decimal,
    min_order_qty: Decimal,
) -> None:
    if qty_step <= 0 or min_order_qty <= 0:
        raise QuantityValidationError("qty_step and min_order_qty must be positive")
    if unit_type == "UNIT":
        if qty_step != qty_step.to_integral_value():
            raise QuantityValidationError("UNIT products require an integer qty_step")
        if min_order_qty != min_order_qty.to_integral_value():
            raise QuantityValidationError("UNIT products require an integer min_order_qty")
    if min_order_qty % qty_step != 0:
        raise QuantityValidationError("min_order_qty must be a multiple of qty_step")


def format_quantity(quantity: Decimal, unit_type: str) -> str:
    if unit_type == "UNIT":
        return str(int(quantity.to_integral_value(rounding=ROUND_HALF_UP)))
    return f"{quantity.quantize(QTY_QUANT, rounding=ROUND_HALF_UP):.3f}"
