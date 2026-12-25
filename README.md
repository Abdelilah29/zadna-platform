# ZADNA | زادنا

Complete React + TypeScript frontend for **ZADNA | زادنا**, an Algerian local-produce marketplace and multi-warehouse logistics platform covering all 6 role-based interfaces (**P0–P12 complete**).

## Run locally

```powershell
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). By default the frontend runs with the shared **MSW** demo database persisted in `localStorage` — no backend is required.

## Environment variables

Copy `frontend/.env.example` to `frontend/.env.local`:

```env
VITE_API_URL=http://localhost:8000      # Backend root URL (without /api/v1)
VITE_USE_MOCKS=true                     # Set false to connect to the live FastAPI backend
VITE_MOCK_MODULES=all                   # Or comma list, e.g. supplies,transfers,delivery
VITE_FEATURES=s13a,s13b,s13c,s13d       # Logistics blocks shipped by the backend
VITE_CLOUDINARY_CLOUD_NAME=
VITE_CLOUDINARY_UPLOAD_PRESET=
```

### Switching from mocks to the real backend

1. Set `VITE_USE_MOCKS=false` (or remove individual modules from `VITE_MOCK_MODULES`).
2. Point `VITE_API_URL` to the deployed FastAPI server (without `/api/v1`).
3. Set `VITE_FEATURES` to match the blocks deployed on the backend (`s13a`, `s13b`, `s13c`, `s13d`). Any absent block automatically hides its routes and navigation links.

## Demo accounts (password: `zadna2026`)

| Role                    | Email                    | Area                         |
| ----------------------- | ------------------------ | ---------------------------- |
| `CUSTOMER` (web)        | `customer@demo.dz`       | `/` Storefront               |
| `CUSTOMER` (mobile)     | `client.mobile@demo.dz`  | `/` Storefront (mobile nav)  |
| `SUPPLIER` (verified)   | `supplier1@demo.dz`      | `/supplier` Supplier portal  |
| `SUPPLIER` (unverified) | `supplier3@demo.dz`      | `/supplier` Supplier portal  |
| `LOCAL_MGR`             | `local.alger@demo.dz`    | `/warehouse` Local warehouse |
| `REGIONAL_MGR`          | `regional.north@demo.dz` | `/rdc` RDC portal            |
| `DELIVERY_AGENT`        | `agent@demo.dz`          | `/delivery` Delivery app     |
| `ADMIN`                 | `admin@demo.dz`          | `/admin` Admin console       |

## Implemented phases (P0–P12)

- **P0–P2**: Tooling, strict 9-token design system, FR/AR RTL & `<Ltr>` isolation, API client, MSW shared database, auth & `RoleGuard`, shared UI components (`/dev/components`).
- **P3–P4**: Customer storefront (wilaya picker, catalog filters, product detail, server cart, COD checkout with `Idempotency-Key`, 6-char delivery code confirmation, per-sub-order tracking).
- **P5**: Supplier portal (dashboard KPIs, products CRUD with live preview, sub-orders from `allowed_transitions`, read-only farm profile).
- **P6**: Local warehouse (Kanban board with drag-and-drop & list toggle, local picking checklist, printable label, delivery agent assignment).
- **P7**: Admin console (users & staff creation, supplier verification, bilingual catalog & categories CRUD, warehouses & 58 wilayas, seasonal CSV import with rejected-rows report).
- **P8 (`s13a`)**: Warehouse/RDC inventory & adjust with mandatory reason, auto-resolved read-only alerts, admin global inventory & replenishment run.
- **P9 (`s13b`)**: Supplier supply requests & history (variance, CSV export, print), local warehouse transfers, RDC QA reception (±2% variance) & transfer dispatch/receive.
- **P10 (`s13c`)**: Mobile-first installable delivery PWA (availability toggle, summary, call/SMS/Maps, 6-char code with shake & 60s cooldown, agent-scoped offline queue for `start`/`fail`, online-only `confirm`); customer saved-address creation and a shared notification center with read state.
- **P11–P12 (`s13d`)**: Admin analytics, system settings, force-cancel by UUID, emergency `OVERRIDE` transfer, customer order rating after `DELIVERED`, README & verification checks.

## Delivery PWA and notifications

Install ZADNA from the browser's install control while signed in as a delivery agent. The app shell is precached and the delivery interface keeps an agent-scoped list and summary for offline viewing. Start and failure actions can be queued offline; delivery confirmation remains online-only and requires the customer's code and cash-collected confirmation. Queued actions synchronize when the connection returns, with failures surfaced in the interface.

The notification center is available in each role interface, refreshes periodically, and marks notifications read through the authenticated API. Customers can save the address entered during checkout for reuse.

## Verification commands

Run from `frontend/`:

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```
