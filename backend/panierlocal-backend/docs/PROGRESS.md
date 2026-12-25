# Build Progress

## Done (code written and statically checked)
- [x] 23 models, 15 enums, Alembic migrations, append-only ledger trigger
- [x] 78 endpoints, services, domain logic (15 unit tests pass)
- [x] Seed scripts, seasonal CSV import, OpenAPI export script, class diagram generator
- [x] Integration test suite written (needs PostgreSQL to run)
- [x] CI workflow, `.env.example`, `.gitignore`, run guides (EN and AR), frontend integration guide

## Still to do on a machine with Docker (cannot be done statically)
- [ ] `alembic upgrade head` / `downgrade base` / `upgrade head`
- [ ] `pytest tests/integration` green
- [ ] `python scripts/seed.py` completes
- [ ] `python scripts/export_openapi.py` and compare paths with the contract
- [ ] Full happy path with the real frontend
