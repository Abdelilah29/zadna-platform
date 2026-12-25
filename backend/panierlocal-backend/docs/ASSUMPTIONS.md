# Assumptions & Environment Notes
1. `docs/openapi.json` was generated structurally (without Pydantic schemas or query parameters) because FastAPI was not installed where the package was built. After installing dependencies run `python scripts/export_openapi.py` to regenerate the full file from the running app, then compare its paths with `docs/API_CONTRACT.md`.
2. Integration tests require a dedicated PostgreSQL 16 database via `TEST_DATABASE_URL` (name must contain `test`). Unit tests need no database.
3. Public registration allows only `CUSTOMER` and `SUPPLIER`; staff and admin accounts are created with `POST /api/v1/admin/users` or by the seed scripts.
4. `GET /health` is served at the service root (`/health`), without database access, as in contract section 9.4. It is not under `/api/v1`.
5. Catalogue filters use the contract names: `wilaya`, `category` (slug, includes direct sub-categories), `q`, `in_season`, `antigaspi`. Extra optional filters (`available_only`, `supplier_id`, `sort`) are additions that do not break the contract.
6. `GET /admin/analytics` accepts optional `from` and `to` dates (default: last 30 days), applied to order creation date.
7. Tool versions used for the lint and format check: ruff 0.16.9, black 26.5.1 (pinned in `requirements.txt`).
8. `Settings` converts `postgresql://` and `postgres://` URLs (Neon, Render) to `postgresql+psycopg://`, because only psycopg 3 is installed. `alembic.ini` holds no URL: `alembic/env.py` reads `DATABASE_URL` from the environment or `.env`.
9. `DEFAULT_LANG` and `APP_ENV` are accepted settings but not yet used by the code.
10. CSV import accepts `name_fr,name_ar,produce_type,months` (the demo file `data/seasons_dirty.csv`) and the legacy `name,type,months[,source]`. Columns are located by header name; `name_ar` is ignored because `seasonal_produce` has no column for it. A headerless file is read as legacy unless its first row clearly matches the new layout. A header lacking name, type or months returns 422 VALIDATION_ERROR. Parsing lives in `app/domain/seasonal_csv.py` (pure, unit-tested).
