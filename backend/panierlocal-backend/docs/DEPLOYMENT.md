# Deployment Guide (Render + Neon PostgreSQL 16)
1. Create a Neon PostgreSQL 16 project and copy the pooled connection URL (`postgresql://...` is accepted and converted to the psycopg driver automatically).
2. Deploy Render Web Service (`panierlocal-backend`, build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
3. Configure `DATABASE_URL`, `JWT_SECRET` (>=32 chars), `CORS_ORIGINS`, `APP_ENV=production`.
4. Run `alembic upgrade head && python scripts/seed.py`.
5. Verify `GET /health` -> `{"status":"ok"}` (at the service root, not under /api/v1).
