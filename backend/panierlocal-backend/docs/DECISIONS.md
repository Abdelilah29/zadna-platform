# Design Decisions
- Sub-order transitions enforced strictly by `app/domain/state_machine.py`.
- `orders.status` derived from active sub-orders (`app/domain/order_status.py`).
- Anti-gaspi computed dynamically from `is_fresh`, `harvested_at`, `ANTIGASPI_HOURS`, and `antigaspi_stock_threshold`.
- Money & quantities use `Decimal` (`ROUND_HALF_UP`) serialized as JSON strings.
- Ownership isolation returns `404 NOT_FOUND`; role mismatch returns `403 FORBIDDEN`.
