from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from app.domain.inventory_rules import (
    compute_availability,
    compute_inventory_status,
    merge_harvested_at,
)
from app.domain.order_status import derive_order_status
from app.domain.pricing import (
    antigaspi_active,
    compute_effective_price,
    compute_line_pricing,
    compute_order_totals,
    compute_sub_order_totals,
    format_money,
    generate_delivery_code,
)
from app.domain.quantities import (
    QuantityValidationError,
    format_quantity,
    validate_product_step_rules,
    validate_quantity,
)
from app.domain.seasonality import (
    clean_display_name,
    is_in_season,
    normalize_produce_name,
    normalize_produce_type,
    parse_months_to_mask,
)
from app.domain.state_machine import allowed_transitions, check_transition

NOW = datetime(2026, 12, 20, 12, 0, 0, tzinfo=UTC)


@pytest.mark.unit
def test_ut01_antigaspi_exact_48h_boundary_is_not_active():
    harvested = NOW - timedelta(hours=48)
    assert antigaspi_active(True, harvested, Decimal("20.000"), Decimal("10.000"), NOW, 48) is False


@pytest.mark.unit
def test_ut02_antigaspi_48h_plus_1s_is_active():
    harvested = NOW - timedelta(hours=48, seconds=1)
    assert antigaspi_active(True, harvested, Decimal("20.000"), Decimal("10.000"), NOW, 48) is True


@pytest.mark.unit
def test_ut03_antigaspi_stock_equal_to_threshold_is_not_active():
    harvested = NOW - timedelta(hours=72)
    assert antigaspi_active(True, harvested, Decimal("10.000"), Decimal("10.000"), NOW, 48) is False


@pytest.mark.unit
def test_ut04_antigaspi_non_fresh_or_missing_harvested_at_is_never_active():
    harvested = NOW - timedelta(hours=100)
    assert antigaspi_active(False, harvested, Decimal("50.000"), Decimal("5.000"), NOW, 48) is False
    assert antigaspi_active(True, None, Decimal("50.000"), Decimal("5.000"), NOW, 48) is False


@pytest.mark.unit
def test_ut05_unit_quantity_rejects_fractional_1_5():
    with pytest.raises(QuantityValidationError):
        validate_quantity(Decimal("1.5"), "UNIT", Decimal("1"), Decimal("1"))
    assert validate_quantity(Decimal("2"), "UNIT", Decimal("1"), Decimal("1")) == Decimal("2")
    assert format_quantity(Decimal("2.000"), "UNIT") == "2"


@pytest.mark.unit
def test_ut06_weight_kg_quantity_step_and_min_order_qty():
    assert validate_quantity(
        Decimal("0.25"), "WEIGHT_KG", Decimal("0.250"), Decimal("0.250")
    ) == Decimal("0.250")
    assert format_quantity(Decimal("1.25"), "WEIGHT_KG") == "1.250"
    with pytest.raises(QuantityValidationError):
        validate_quantity(Decimal("0.300"), "WEIGHT_KG", Decimal("0.250"), Decimal("0.250"))
    with pytest.raises(QuantityValidationError):
        validate_quantity(Decimal("0.250"), "WEIGHT_KG", Decimal("0.250"), Decimal("0.500"))


@pytest.mark.unit
def test_ut07_pricing_decimal_rounding_and_plan_example():
    # Plan example: 1450 - 120 + 300 = 1630
    line1 = compute_line_pricing(Decimal("120.00"), Decimal("2.500"), True, Decimal("40"))
    assert line1.gross == Decimal("300.00")
    assert line1.discount_applied == Decimal("120.00")
    assert line1.line_total == Decimal("180.00")

    line2 = compute_line_pricing(Decimal("1150.00"), Decimal("1"), False, Decimal("40"))
    so1 = compute_sub_order_totals([line1])
    so2 = compute_sub_order_totals([line2])
    order = compute_order_totals([so1, so2], Decimal("300.00"))
    assert order.subtotal_dzd == Decimal("1450.00")
    assert order.discount_total_dzd == Decimal("120.00")
    assert order.delivery_fee_dzd == Decimal("300.00")
    assert order.total_dzd == Decimal("1630.00")
    assert format_money(order.total_dzd) == "1630.00"
    assert compute_effective_price(Decimal("120.00"), True, Decimal("40")) == Decimal("72.00")


@pytest.mark.unit
def test_ut08_state_machine_illegal_jump_pending_to_delivered():
    res = check_transition("PENDING", "DELIVERED", "DELIVERY_AGENT", True)
    assert res.allowed is False
    assert res.error_code == "ILLEGAL_TRANSITION"
    assert res.http_status == 409


@pytest.mark.unit
def test_ut09_state_machine_wrong_actor_returns_403():
    res = check_transition("PENDING", "CONFIRMED", "CUSTOMER", True)
    assert res.allowed is False
    assert res.error_code == "FORBIDDEN"
    assert res.http_status == 403

    res2 = check_transition("PENDING", "CONFIRMED", "SUPPLIER", False)
    assert res2.allowed is False
    assert res2.http_status == 403


@pytest.mark.unit
def test_ut10_state_machine_legal_path_and_terminal_states():
    assert check_transition("PENDING", "CONFIRMED", "SUPPLIER", True).allowed is True
    assert check_transition("CONFIRMED", "PREPARING", "LOCAL_MGR", True).allowed is True
    assert check_transition("PREPARING", "READY", "SUPPLIER", True).allowed is True
    assert check_transition("READY", "OUT_FOR_DELIVERY", "DELIVERY_AGENT", True).allowed is True
    assert check_transition("OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY_AGENT", True).allowed is True
    assert allowed_transitions("DELIVERED", "ADMIN", True) == []
    assert allowed_transitions("REJECTED", "SUPPLIER", True) == []
    assert allowed_transitions("CANCELLED", "CUSTOMER", True) == []
    assert allowed_transitions("PENDING", "SUPPLIER", True) == ["CONFIRMED", "REJECTED"]
    assert allowed_transitions("PENDING", "CUSTOMER", True) == ["CANCELLED"]


@pytest.mark.unit
def test_ut11_parent_order_status_derived_from_sub_orders():
    assert derive_order_status(["PENDING", "CONFIRMED"]) == "PENDING"
    assert derive_order_status(["REJECTED", "CONFIRMED"]) == "CONFIRMED"
    assert derive_order_status(["REJECTED", "CANCELLED"]) == "CANCELLED"
    assert derive_order_status(["DELIVERED", "READY"]) == "READY"
    assert derive_order_status(["DELIVERED", "REJECTED"]) == "DELIVERED"


@pytest.mark.unit
def test_ut12_seasonality_bitmask_and_range_parsing():
    mask = parse_months_to_mask("juin-sept")
    assert is_in_season(mask, 5) is False
    assert is_in_season(mask, 6) is True
    assert is_in_season(mask, 9) is True
    assert is_in_season(mask, 10) is False

    wrap_mask = parse_months_to_mask("nov-févr")
    assert is_in_season(wrap_mask, 11) is True
    assert is_in_season(wrap_mask, 12) is True
    assert is_in_season(wrap_mask, 1) is True
    assert is_in_season(wrap_mask, 2) is True
    assert is_in_season(wrap_mask, 3) is False

    assert is_in_season(None, 6) is False
    with pytest.raises(ValueError):
        parse_months_to_mask("xyz")


@pytest.mark.unit
def test_ut13_produce_normalization_and_types():
    assert normalize_produce_name("  Tomate   Cerisé  ") == "tomate cerise"
    assert clean_display_name("  pOmMeS   de   terre ") == "Pommes de terre"
    assert normalize_produce_type("Légume") == "VEGETABLE"
    assert normalize_produce_type("FRUIT") == "FRUIT"
    assert normalize_produce_type("autre") == "OTHER"


@pytest.mark.unit
def test_ut14_inventory_status_and_availability():
    assert compute_inventory_status(Decimal("0.000"), Decimal("10.000")) == "OUT_OF_STOCK"
    assert compute_inventory_status(Decimal("10.000"), Decimal("10.000")) == "LOW_STOCK"
    assert compute_inventory_status(Decimal("10.001"), Decimal("10.000")) == "AVAILABLE"

    assert compute_availability(Decimal("5.000"), Decimal("0.000")) == "IN_STOCK"
    assert compute_availability(Decimal("0.000"), Decimal("20.000")) == "COMING_SOON"
    assert compute_availability(Decimal("0.000"), Decimal("0.000")) == "UNAVAILABLE"


@pytest.mark.unit
def test_ut15_harvested_at_conservative_merge_and_delivery_code():
    older = NOW - timedelta(hours=60)
    newer = NOW - timedelta(hours=10)
    assert merge_harvested_at(Decimal("15.000"), older, newer) == older
    assert merge_harvested_at(Decimal("0.000"), older, newer) == newer
    code = generate_delivery_code()
    assert len(code) == 6
    assert code.isalnum() and code == code.upper()
    validate_product_step_rules("UNIT", Decimal("1"), Decimal("2"))
    with pytest.raises(QuantityValidationError):
        validate_product_step_rules("UNIT", Decimal("0.5"), Decimal("1"))
