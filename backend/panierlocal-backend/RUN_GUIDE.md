# Run Guide: PanierLocal x ZADNA OS Backend

Everything you need to run, test and connect this backend. Arabic version: `RUN_GUIDE_AR.md`.

## 0. Prerequisites
| Tool | Version | Check |
|---|---|---|
| Python | 3.12 (3.13 should also work) | `python --version` |
| Docker Desktop (or Docker Engine + compose plugin) | recent | `docker compose version` |
| Git, curl, jq (optional, for the smoke test) | any | |

## 1. Start PostgreSQL 16
From the project root (the folder that contains `docker-compose.yml`):
```bash
docker compose up -d
docker compose ps          # wait until the db service is "healthy"
```
Port 5432 already used? Stop the other PostgreSQL, or change the left side of `"5432:5432"` in `docker-compose.yml` and in `DATABASE_URL`.

## 2. Python environment
macOS / Linux:
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```
Windows PowerShell:
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1      # if blocked: Set-ExecutionPolicy -Scope Process Bypass
pip install -r requirements.txt
```

## 3. Configuration
```bash
cp .env.example .env            # macOS / Linux
Copy-Item .env.example .env     # Windows PowerShell
```
`.env.example` starts with a dot, so some file managers and unzip tools hide it. A visible identical copy named `env.example` is included: `Copy-Item env.example .env`.
Do not create `.env` with `echo >` in Windows PowerShell 5 (it writes UTF-16). `DATABASE_URL` may use `postgresql+psycopg://` or plain `postgresql://` (converted automatically).
Edit `.env` and set a real `JWT_SECRET` (at least 32 random characters):
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```
Add your frontend origin to `CORS_ORIGINS` (default already allows `http://localhost:5173`).

## 4. Create the schema and load demo data
```bash
alembic upgrade head            # creates the 23 tables + the append-only ledger trigger
python scripts/seed.py          # 58 wilayas, RDCs, hubs, demo users, ~20 products, seasonal CSV
```
Expected last line: `seed.py completed successfully.`
Smaller seed (fewer rows) for quick tests: `python scripts/seed_min.py`.

## 5. Run the API
```bash
uvicorn app.main:app --reload --port 8000
```
Check:
- Liveness: http://localhost:8000/health returns `{"status":"ok"}`
- Interactive docs (Swagger): http://localhost:8000/docs
- API base for the frontend: `http://localhost:8000/api/v1`

## 6. Try it (demo accounts, password `DemoPass123!`)
| Role | Email |
|---|---|
| CUSTOMER | customer@demo.dz |
| SUPPLIER (verified) | supplier1@demo.dz, supplier2@demo.dz |
| SUPPLIER (not verified) | supplier3@demo.dz |
| LOCAL_MGR | local.alger@demo.dz |
| REGIONAL_MGR | regional.north@demo.dz |
| DELIVERY_AGENT | agent@demo.dz |
| ADMIN | admin@demo.dz |

In Swagger: `POST /api/v1/auth/login`, copy `access_token`, click **Authorize**, paste it (the Bearer token only).
Or run the curl happy path in `FRONTEND_INTEGRATION.md` section 10.

## 7. Tests and quality checks
Unit tests need no database:
```bash
pytest tests/unit
```
Integration tests need a separate PostgreSQL database whose name contains `test` (they truncate tables):
```bash
docker compose exec db createdb -U panierlocal panierlocal_test
export TEST_DATABASE_URL=postgresql+psycopg://panierlocal:panierlocal@localhost:5432/panierlocal_test   # Windows: $env:TEST_DATABASE_URL="..."
pytest -q --cov=app
ruff check .
black --check .
```
Without `TEST_DATABASE_URL`, integration tests are skipped (not failed).
Migration round trip: `alembic upgrade head && alembic downgrade base && alembic upgrade head`.

## 8. Connect the frontend
1. Frontend `.env`: `VITE_API_URL=http://localhost:8000` (no trailing slash, no `/api/v1`).
2. Backend `.env`: make sure `CORS_ORIGINS` contains the frontend URL, then restart uvicorn.
3. Follow `FRONTEND_INTEGRATION.md` and `docs/API_CONTRACT.md`.

## 9. Reset everything
```bash
docker compose down -v          # deletes the database volume
docker compose up -d
alembic upgrade head && python scripts/seed.py
```

## 10. Deploy (Render + Neon)
See `docs/DEPLOYMENT.md`. In short: Neon database URL into `DATABASE_URL` (use `postgresql+psycopg://`), a strong `JWT_SECRET`, `CORS_ORIGINS` set to the deployed frontend URL, build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, then run `alembic upgrade head` and `python scripts/seed.py` against Neon.
Health check path on Render: `/health`.

## 11. Troubleshooting
| Symptom | Fix |
|---|---|
| `ModuleNotFoundError: No module named 'app'` | Run commands from the project root, with the venv active |
| `connection refused` on port 5432 | `docker compose ps`; wait for healthy; check `DATABASE_URL` |
| `password authentication failed` | `.env` credentials differ from the compose ones; reset with section 9 |
| `relation "users" does not exist` | You skipped `alembic upgrade head` |
| `could not import psycopg` | `pip install -r requirements.txt` inside the active venv |
| CORS error in the browser | Add the exact frontend origin (scheme, host, port) to `CORS_ORIGINS`, restart |
| Frontend gets 401 after some time | Token lasts 120 minutes by design; log in again |
| Integration tests skipped | Set `TEST_DATABASE_URL` (section 7) |
| Render first request is slow | Free tier sleeps after about 15 minutes; call `/health` first |
