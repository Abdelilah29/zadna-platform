# Defect Resolution Report

| # | Defect | Files Repaired | Verification |
|---|---|---|---|
| 1 | `app/main.py` referenced non-existent `settings.log_level`, `settings.app_name`, `settings.app_version` and omitted `RequestIdMiddleware` | `app/core/config.py`, `app/main.py` | Verified via `py_compile` & AST check |
| 2 | `app/api/deps.py` + 14 route modules imported missing `app.db.session` instead of `app.core.db` | `app/api/deps.py`, all 14 files in `app/api/routes/` | Verified 0 broken internal imports |
| 3 | `app/api/deps.py` overwrote `TOKEN_EXPIRED`/`NOT_AUTHENTICATED` with `UNAUTHORIZED` | `app/api/deps.py` | Verified Section 9.2 error codes |
| 4 | Services imported missing `app.models.ordering` instead of `app.models.orders` / `app.models.shopping` | `order_service.py`, `delivery_service.py`, `analytics_service.py`, `cart_service.py` | Verified 0 broken internal imports |
| 5 | Non-contract error codes (`EMPTY_CART`, `INVALID_QUANTITY_STEP`, `400 INVALID_DELIVERY_CODE`, `422 WILAYA_NOT_SERVED`) | `order_service.py`, `delivery_service.py`, `cart_service.py`, `catalog_service.py`, `orders.py` | Verified 0 non-contract error codes |
| 6 | Ownership isolation returned 403 instead of 404 for another user's product/order | `catalog_service.py`, `order_service.py` | Verified against Rule 10 |
| 7 | Route paths, HTTP verbs, and schemas drifted from Section 9.1 (82 -> 78 routes) + missing `cancel_transfer` | All 14 files in `app/api/routes/`, `app/services/transfer_service.py` | Verified 78/78 endpoints, 0 missing, 0 extra, 0 call issues |

## Second pass (review of the delivered archive)
| # | Defect | Fix |
|---|---|---|
| 8 | `order_service.py` imported `Cart`/`CartItem` from `app.models.orders`; they live in `app.models.shopping` (ImportError at startup) | Import from `app.models.shopping` |
| 9 | `.env.example`, `.gitignore`, `.github/workflows/ci.yml` were missing from the archive | Added |
| 10 | `GET /health` was under `/api/v1` and queried the database; contract says service root, no database | Moved to `/health`, no database access, unit test added |
| 11 | Catalogue query names (`wilaya_code`, `category_id`, `antigaspi_only`, `in_season_only`) differed from contract | Aliased to `wilaya`, `category` (slug), `antigaspi`, `in_season`; tests and docs updated |
| 12 | `GET /suppliers/products` ignored `q`, `category`, `is_active`; `GET /admin/analytics` ignored `from`/`to` | Implemented |
| 13 | Autouse `reset_state` fixture required the test database for every test, so unit tests were skipped without `TEST_DATABASE_URL` | Database fixture requested only for integration tests |
| 14 | Duplicate `APP_NAME`/`APP_VERSION` in settings; 39 files not black-formatted; ruff findings | Cleaned |
| 15 | README claimed "0 broken imports" | Verification log rewritten honestly |
| 16 | Plain `postgresql://` URLs (Neon, Render) would load psycopg2, which is not installed; `alembic.ini` duplicated the credentials | Settings normalises the scheme; `alembic.ini` URL removed; `.env.example` rewritten and checked against `Settings` by `tests/unit/test_config.py` |
| 17 | `import_seasonal_csv` read column 2 as the produce type, so the demo CSV (`name_fr,name_ar,produce_type,months`) was rejected entirely and `seasonal_produce` stayed empty. `test_catalog_seasonality` also called `len()` on an int | Header-aware parser supporting both layouts (`app/domain/seasonal_csv.py`); service rewritten to use it; tests fixed and added |
