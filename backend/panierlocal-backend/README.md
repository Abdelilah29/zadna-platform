# PanierLocal x ZADNA OS — Backend API

FastAPI + SQLAlchemy 2.0 + PostgreSQL 16 backend implementing all 78 API contract v1 endpoints, 23-table schema, append-only inventory ledger trigger, atomic multi-supplier checkout with `SELECT ... FOR UPDATE`, and full logistics/delivery workflows.

## Run it
Full step-by-step guide (Windows, macOS, Linux, tests, frontend connection, deployment, troubleshooting): **`RUN_GUIDE.md`** (Arabic: `RUN_GUIDE_AR.md`).

```bash
docker compose up -d
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # then set JWT_SECRET
alembic upgrade head
python scripts/seed.py
uvicorn app.main:app --reload   # http://localhost:8000/docs  and  /health
```

## Documents
| File | For |
|---|---|
| `RUN_GUIDE.md` / `RUN_GUIDE_AR.md` | Running and testing the backend |
| `FRONTEND_INTEGRATION.md` | Frontend developer handover |
| `docs/API_CONTRACT.md`, `docs/openapi.json` | Endpoint contract |
| `docs/DECISIONS.md`, `docs/ADR.md`, `docs/ASSUMPTIONS.md` | Design decisions and open points |
| `docs/DEPLOYMENT.md` | Render + Neon |

## Demo Accounts (Password: `DemoPass123!`)
- `customer@demo.dz`, `supplier1@demo.dz`, `supplier2@demo.dz`, `supplier3@demo.dz` (unverified), `local.alger@demo.dz`, `regional.north@demo.dz`, `agent@demo.dz`, `admin@demo.dz`.

## Verification Log (honest)
**Checked by static analysis only (no PostgreSQL, no FastAPI runtime was available when this package was prepared):**
- All Python files parse; `ruff check .` and `black --check .` pass (ruff 0.16.9, black 26.5.1).
- Every `app.*` import resolves to a real module and a real name (this found and fixed a broken `Cart`/`CartItem` import in `order_service.py`).
- 78 endpoints present; paths and methods match contract section 9; `GET /health` is at the service root with no database access; query parameter names of catalogue, supplier products and analytics follow the contract.
- 23 model tables and 23 `create_table` calls in the initial migration; the append-only trigger is in its own migration.
- Pure domain unit tests: 15 passed.

**NOT executed yet. Run these first on your machine (see `RUN_GUIDE.md`):**
- `alembic upgrade head`, `downgrade base`, `upgrade head` on PostgreSQL 16.
- `pytest tests/integration` against PostgreSQL (checkout, concurrency, ledger reconciliation, state machine).
- `python scripts/seed.py` and `python scripts/export_openapi.py`.
Expect small runtime fixes the first time; report any traceback and fix it before building on top.
