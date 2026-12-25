# Architecture Decision Records

## ADR-1: Layered Modular Monolith & Append-Only Ledger
Routes (HTTP) -> Services (transactions & RBAC) -> Domain (pure Decimal/state-machine) -> Models. Every stock mutation appends to `inventory_movements` protected by PostgreSQL trigger `trg_inventory_movements_append_only`.

## ADR-2: Ordered Row Locks (`SELECT FOR UPDATE`) & Idempotent Checkout
`POST /api/v1/orders` locks `warehouse_inventories` ordered by `product_id ASC` and enforces `(customer_id, idempotency_key)` uniqueness, returning `200 OK` on replay and `409 INSUFFICIENT_STOCK` on shortage.

## ADR-3: In-Memory Login Rate Limiter & Render + Neon Free-Tier Hosting
Thread-safe in-memory sliding window (`5 attempts / 60s`) avoids Redis cost for MVP; documented for single-worker Render deployments.
