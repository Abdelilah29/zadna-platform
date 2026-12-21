# MASTER PROMPT: PanierLocal × ZADNA OS, complete frontend (6 interfaces, 1 project)

## 0. Role and mission

You are a senior React + TypeScript engineer and product designer. Build the COMPLETE FRONTEND of "ZADNA | زادنا" (PanierLocal), an Algerian local-produce marketplace with its logistics layer, as ONE project with six role-based interfaces:

1. Customer storefront (anonymous browsing + CUSTOMER)
2. Supplier portal (SUPPLIER)
3. Local wilaya warehouse (LOCAL_MGR)
4. Regional distribution centre, RDC (REGIONAL_MGR)
5. Delivery agent app (DELIVERY_AGENT)
6. Admin console (ADMIN)

**Frontend only.** The backend (FastAPI + PostgreSQL) is written by another developer. Do not create any server, database, ORM, migration or backend file. Work only inside `frontend/`.

**The backend is fixed.** Never modify it, never propose changes to it, never depend on an endpoint or field that is not in the contract. The frontend adapts to the backend, not the reverse.

## 1. Sources and precedence

Read these before planning:

1. `docs/PanierLocal_ZADNA_Backend_Reference_v1.pdf`: API contract. Section 9 (endpoints, DTOs, errors), section 10 (integration guide), section 7 (business rules), section 8.1 (permissions).
2. This master prompt.
3. `docs/specs/`: the per-interface documents and prompts, for screen layout and visual detail only.

**Precedence: backend contract > this master prompt > specs.** The specs were written before the contract and contain outdated items. In particular, ignore everywhere:

- Any backend technology or `server/` folder mentioned in the specs: the only backend is the FastAPI + PostgreSQL service described in the PDF.
- The specs' own endpoints, types, mock flows and status transitions.
- Separate apps (`apps/*`, `/client`, `/supplier`...): see section 2.
- "The PDF UI Reference wins": it applies to visual design only, never to data or behaviour.
- References to documents that are not in `docs/`: do not wait for them.

**Never invent** an endpoint, field, enum value or error code. If a spec feature has no support in the contract, apply section 8.

## 2. Project structure

One Vite application, six lazy-loaded areas, one login, redirect by `user.role`. This keeps one origin for CORS, one deployment and one shared mock database.

```
frontend/
├─ docs/                      contract PDF, specs/
├─ public/                    icons, heritage/ (own SVG line art)
├─ src/
│  ├─ app/                    router, providers, RoleGuard
│  ├─ api/                    http client, types, one module per domain, query keys
│  ├─ mocks/                  MSW handlers per domain + in-memory db + seed
│  ├─ design/                 tokens.css, motion.css
│  ├─ components/ui/          shared components
│  ├─ i18n/                   fr.json, ar.json (namespaced per area)
│  ├─ lib/                    money, quantity, dates, ltr, cloudinary
│  └─ features/
│     ├─ auth/  storefront/  supplier/  warehouse/  rdc/  delivery/  admin/
├─ tests/                     Vitest + Playwright smoke + axe
├─ .env.example
└─ package.json
```

Use **npm** (the backend CI plan runs `npm run build`, eslint and prettier check).

Routes: `/` storefront · `/login` `/register` · `/supplier/*` · `/warehouse/*` · `/rdc/*` · `/delivery/*` · `/admin/*`. An area never imports from another area.

## 3. Tech stack

Vite, React 18, TypeScript strict, Tailwind CSS 3, React Router v6, TanStack Query, TanStack Table v8, Zustand (UI state only), React Hook Form + Zod, i18next, Framer Motion, lucide-react (stroke 1.75), Recharts, decimal.js, date-fns, MSW, vite-plugin-pwa (one manifest), @dnd-kit (warehouse and RDC boards), papaparse, @react-pdf/renderer (receipts and labels), qrcode.react, Leaflet (only for the fixed coordinates of warehouses in admin).

## 4. Design system (strict, no other colors or fonts)

| Token | Hex | Use |
|---|---|---|
| olive | #354F32 | navigation, sidebars, table headers, primary CTA, CONFIRMED |
| green | #6B8E45 | available, ready, delivered, received |
| cream | #F7F4E9 | page canvas |
| white | #FFFFFF | cards, 1px border rgba(53,79,50,0.10), radius 12–16px |
| earth | #A4774E | origin tags, secondary chart series |
| terracotta | #C85A32 | out of stock, rejected, cancelled, destructive, anti-gaspi |
| amber | #D9A21B | low stock, pending, requested, warnings |
| blueslate | #4A6A82 | in transit, reserved, out for delivery |
| charcoal | #252A24 | text and figures |

- Fonts: Sora 600/700 (titles, prices, KPIs), Inter 400/500 (body), IBM Plex Sans Arabic (AR).
- Density per area (type scale, sidebar width, row height): follow the matching spec.
- Shadows: rest `0 2px 8px rgba(37,42,36,.06)`, hover `0 10px 24px rgba(37,42,36,.12)`, overlay `0 16px 48px rgba(37,42,36,.18)`, sticky `0 4px 16px rgba(37,42,36,.08)`.
- Buttons: primary, secondary, ghost, destructive; states default, hover, pressed (scale .98), focus (2px olive ring), disabled, loading, success.
- Motion 150–200ms ease-out with a `prefers-reduced-motion` fallback.
- Heritage line art (zellij, olive and date branches, tajine, couscous, fennec) at 4–8% opacity, only in heroes, sidebar footers, headers and empty states. Never behind text, prices, forms or tables.
- WCAG AA. Status is always icon + text + color. Do not use amber or green as small text on white: use charcoal text with a colored icon or tint.
- Slogan: «بلادنا غنية بخيراتها، وزادنا يجمعها ليك».

One `StatusPill` with a single mapping:
`PENDING`, `REQUESTED` amber · `CONFIRMED`, `APPROVED` olive · `PREPARING` amber · `READY` green (amber "Prêt à récupérer" in the delivery app) · `OUT_FOR_DELIVERY`, `IN_TRANSIT` blueslate · `DELIVERED`, `RECEIVED`, `AVAILABLE` green · `LOW_STOCK`, `COMING_SOON` amber · `REJECTED`, `CANCELLED`, `OUT_OF_STOCK`, `UNAVAILABLE` terracotta.

## 5. FR / AR and formats

- Toggle sets `<html lang dir>`. Logical Tailwind classes only (`ms/me/ps/pe/start/end`). In AR: sidebars on the right, drawers from the left, steppers, boards and chevrons mirrored.
- Order numbers, SKUs, phones, plates and delivery codes are wrapped in `<Ltr>`.
- API data: show `name_ar` in AR, `name_fr` in FR. Western digits.
- Money: `1 250 DA` (FR), `1 250 د.ج` (AR).
- Dates: API gives UTC; display in Africa/Algiers.

## 6. API layer (the core of this project)

### 6.1 Environment

```
VITE_API_URL=http://localhost:8000      # without /api/v1
VITE_USE_MOCKS=true
VITE_MOCK_MODULES=all                   # or a comma list, e.g. supplies,transfers,delivery
VITE_FEATURES=s13a,s13b,s13c,s13d       # logistics blocks the backend really ships
VITE_CLOUDINARY_CLOUD_NAME=
VITE_CLOUDINARY_UPLOAD_PRESET=
```

All calls go to `VITE_API_URL + /api/v1`, except `GET /health` at the root. Switching one module from mock to real must need no code change. A block absent from `VITE_FEATURES` has its navigation, routes and buttons removed.

### 6.2 Rules

- One typed HTTP client. `Authorization: Bearer <token>`. No refresh token (120 min).
- On 401 `NOT_AUTHENTICATED` or `TOKEN_EXPIRED`: clear session, go to `/login`. `INVALID_CREDENTIALS` stays on the form.
- Error shape `{error:{code,message,details}}`. Branch on `code`, never on `message`. Translate every code. Show `X-Request-ID` in error toasts.
- **Money and quantities are strings.** No `Number` arithmetic on them; totals come from the API. Use decimal.js only for previews.
- Lists: `?page&page_size` (max 100), response `{items,page,page_size,total}`. Some endpoints return a plain array (wilayas, categories, warehouses, agents, assigned deliveries).
- Optional fields are present with `null`. IDs are UUID strings; `wilaya.code` is an integer.
- **Action buttons come only from `allowed_transitions`.** Never re-implement the state machine in the UI.
- `POST /orders` sends `Idempotency-Key`: `crypto.randomUUID()` per checkout attempt, reused on retry. Replay returns 200.
- Call `/health` at startup; if it takes more than 3 s, show a "server waking up" banner.
- Notifications: poll every 30–60 s. No WebSocket.
- Images: upload to Cloudinary from the browser, send only the URL.
- Roles: `CUSTOMER, SUPPLIER, LOCAL_MGR, REGIONAL_MGR, DELIVERY_AGENT, ADMIN`.

### 6.3 Endpoints (all under /api/v1)

```
AUTH/REF   POST /auth/register · POST /auth/login · GET /auth/me
           GET /wilayas · GET /categories
CATALOG    GET /catalog?wilaya&category&q&in_season&antigaspi · GET /catalog/{id}?wilaya
           GET /catalog/{id}/alternatives?wilaya                       [s13a, optional]
CART       GET /cart · PUT /cart/items · DELETE /cart/items/{product_id} · DELETE /cart
ORDERS     POST /orders · GET /orders/my · GET /orders/{id}
           POST /sub-orders/{id}/transitions  {to_status, reason, delivery_code}
           POST /orders/{id}/rating                                    [s13d]
SUPPLIER   GET|POST /suppliers/products · PATCH|DELETE /suppliers/products/{id}
           GET /suppliers/dashboard · GET /suppliers/sub-orders
           GET|POST /suppliers/supply-requests
           POST /suppliers/supply-requests/{id}/dispatch               [s13b]
WAREHOUSE  GET /warehouse/orders · GET /warehouse/agents · POST /orders/{id}/assign-agent {agent_id}
           GET /warehouse/inventory · POST /warehouse/inventory/adjust · GET /alerts   [s13a]
RDC        GET /rdc/supplies · POST /rdc/supplies/{id}/approve|reject|receive          [s13b]
TRANSFERS  GET|POST /transfers · PATCH /transfers/{id}/approve|dispatch|receive|reject|cancel [s13b]
DELIVERY   GET /deliveries/assigned · GET /deliveries/summary · PATCH /deliveries/availability
           POST /deliveries/{id}/start|confirm|fail       ({id} = order id)            [s13c]
COMMON     GET|POST /addresses · PATCH|DELETE /addresses/{id}
           GET /notifications · PATCH /notifications/{id}/read                         [s13c]
ADMIN      GET|POST /admin/users · PATCH /admin/users/{id} · POST /admin/suppliers/{id}/verify
           POST /admin/seasonal-produce/import (multipart "file")
           GET /admin/products · PATCH /admin/products/{id}
           GET|POST /admin/categories · PATCH|DELETE /admin/categories/{id}
           GET /admin/wilayas · PATCH /admin/wilayas/{code}
           GET|POST /admin/warehouses · PATCH /admin/warehouses/{id}
           POST /admin/replenishment/run                                               [s13a]
           GET|PATCH /admin/settings · POST /admin/orders/{id}/force-cancel
           POST /admin/transfers/override · GET /admin/analytics                       [s13d]
```

### 6.4 Types

Write `src/api/types.ts` from PDF sections 9.3 to 9.14, copying every field exactly: `User, SupplierProfile, Wilaya, Category, Product, Cart, Order, SubOrder, OrderItem, SupplierProduct, Warehouse, Address, Notification, InventoryRow, Alert, SupplyRequest, Transfer`, plus request bodies and analytics/settings. Enums from section 6.3. When the live `/openapi.json` exists, generate types with openapi-typescript and report every difference.

### 6.5 Mocks

MSW handlers return the exact JSON shapes of section 9 and keep a shared in-memory database (persisted in localStorage, with a "reset demo data" dev button), so an action in one area is visible in the others. Mocks alone implement server rules: pricing, anti-gaspi (fresh, older than 48 h, above stock threshold, -40 %), sub-order split, actor matrix, parent status, stock reservation, delivery code.

Mock these errors: 401, 403, 404, 404 WILAYA_NOT_SERVED, 409 INSUFFICIENT_STOCK / CART_WILAYA_MISMATCH / ILLEGAL_TRANSITION / STATE_CONFLICT / DUPLICATE, 422 INVALID_QUANTITY / INVALID_DELIVERY_CODE, 429.

Seed: 58 wilayas; 4 RDC; hubs Alger 16, Blida 9, Béjaïa 6, Constantine 25, Annaba 23, Oran 31; about 24 products (UNIT and WEIGHT_KG; IN_STOCK, COMING_SOON, UNAVAILABLE, anti-gaspi, in season, one LOW_STOCK); an order with two sub-orders in different statuses. Accounts: customer@demo.dz, supplier1@demo.dz, supplier2@demo.dz, supplier3@demo.dz (unverified), local.alger@demo.dz, regional.north@demo.dz, agent@demo.dz, admin@demo.dz. Real Algerian content, no Lorem ipsum.

## 7. The six interfaces

### 7.1 Customer storefront (mobile 390 first, then desktop 1440; one responsive codebase)
- Navbar, mobile bottom tabs, footer, FR|AR, wilaya picker (58; disable `is_served: false`).
- Home, listing with filters (category, search, in season, anti-gaspi), product page. All need the chosen wilaya.
- Availability: IN_STOCK; COMING_SOON = "Bientôt dispo"; UNAVAILABLE = show alternatives (s13a).
- Quantity stepper uses `unit_type`, `qty_step`, `min_order_qty`, `available_qty`.
- Cart drawer/sheet: server cart, grouped by supplier, per-line `problem`. Guest adding to cart goes to login and returns. On wilaya mismatch, offer to clear.
- Checkout (COD): saved address (s13c) or typed address + phone + note. On INSUFFICIENT_STOCK show details and return to cart.
- Confirmation with a prominent 6-character `delivery_code`.
- My orders: **one tracker per sub-order**; the order status is only a summary. Cancel when allowed. Show delivery agent when set. Rating after DELIVERED (s13d, stars + comment).
- Register (CUSTOMER or SUPPLIER), profile (read-only), addresses, notifications, all feedback states.

### 7.2 Supplier portal (desktop 1440)
- Sidebar, verification banner from `is_verified`.
- Registration with `supplier_profile`: farm names FR/AR, wilaya, address, descriptions FR/AR, logo URL.
- Dashboard: counts per sub-order status, products total/active, delivered revenue.
- Products: table, create/edit form with live preview, soft delete. SKU, FR/AR, category, unit type, price, qty step, min qty, fresh, anti-gaspi threshold, image. Unverified: products shown "en attente de vérification".
- **Customer sub-orders** (required, absent from the old spec): table and detail; Confirm, Reject with reason, Preparing, Ready from `allowed_transitions`.
- Supply requests to RDC (s13b, verified only): create (product, RDC, quantity, harvest date, proposed price, delivery date, vehicle), stepper REQUESTED → APPROVED → IN_TRANSIT → RECEIVED (+ REJECTED, CANCELLED), dispatch when APPROVED.
- History of RECEIVED requests: requested vs received variance, client-side PDF receipt and CSV.

### 7.3 Local warehouse (desktop 1440)
- Header with `assigned_warehouse`. Overview built from orders, inventory, alerts and transfers.
- Order board: cards are **sub-orders**, columns CONFIRMED → PREPARING → READY, list toggle. Drag and drop only for allowed transitions.
- Picking checklist and printable label (local UI aid only), then "Mark READY". Show COD = order total.
- Assign agent modal (parent order, agents with availability and active deliveries). The warehouse **never** sets OUT_FOR_DELIVERY; the agent does.
- Inventory: available, reserved, incoming, threshold, status; adjust with mandatory reason (s13a). Alerts are read-only and resolve automatically.
- Transfers: list, request a replenishment, receive IN_TRANSIT with `qty_received` per item (s13b).

### 7.4 RDC (desktop 1440)
- Overview, inventory with adjust, alerts (s13a), scoped to the RDC.
- Supplier supplies: tabs by status; approve, reject with reason.
- QA reception: received quantity, variance indicator (±2 %, UI only), checklist summarised into `qa_note`, `quality_approved`, photo URL. Explain that only approved goods enter stock.
- Local requests = transfers with status REQUESTED: approve or reject. A smaller quantity can only be set as `qty_shipped` at dispatch.
- Transfer board REQUESTED → APPROVED → IN_TRANSIT → RECEIVED with detail drawer; dispatch with shipped quantities and ETA; receive inter-RDC transfers.

### 7.5 Delivery app (mobile 390×844 PWA)
- Home: availability toggle, summary (assigned, completed today, failed today, COD total).
- Assigned list and detail (built from the list data): address, customer call/SMS, item count, COD, "Open in Maps" using the text address.
- Start delivery (start), then confirm: **6 alphanumeric characters** read out by the customer, plus a local "cash collected" checkbox and optional proof photo URL.
- The agent never receives or displays the code. Wrong code: shake; after 3 tries, 60 s UI cooldown.
- Report failure with reason: the order shows a "delivery failed" state.
- Offline: cached list and Amber banner; queue only `start` and `fail`, show them as "pending sync". `confirm` requires network and is never shown as delivered before the server answers.
- Profile: name, phone, language, logout. Targets ≥ 48px, main CTA 56px.

### 7.6 Admin console (desktop 1440)
- Dashboard from `/admin/analytics` (orders by status, revenue, anti-gaspi discounts, top products, open alerts).
- Users: filters, create staff with warehouse, edit, activate/deactivate.
- Supplier verification: supplier list from `/admin/users?role=SUPPLIER`, profile review, verify / unverify.
- Products (FR/AR, activate, correct), categories CRUD, wilayas, warehouses (create, edit, parent RDC, deactivate).
- **Seasonal CSV import** (graded, required): upload, report counts, table of rejected lines.
- Global inventory and alerts (warehouse selector), replenishment run (s13a).
- Transfers and emergency override with reason and typed "OVERRIDE" (UI guard).
- Settings: anti-gaspi hours, anti-gaspi %, delivery fee only. Force-cancel by order id (s13d).

## 8. Features the contract does not support

**Do not build them, not even as fake screens or "coming soon" buttons.** The backend project is graded on fidelity between the delivered application and its documentation. List them in `frontend/docs/OUT_OF_SCOPE.md`:

- Storefront: promo codes, loyalty points, favorites, 15-minute cart reservation, delivery time slots, live tracking map, photo reviews, "notify me", subscriptions, producer profile pages, password reset, profile editing.
- Supplier: document/RIB/NIF upload, Pending/Rejected verification states, edit or cancel of a supply request, market price range, driver name field, ZIP export of server receipts.
- Warehouse/RDC: live stock of other warehouses in a cascade view, demand-based smart distribution, movement ledger screen, lots and expiry, snooze or manual resolve of alerts, cycle count sessions.
- Delivery: history screen, vehicle and insurance data, SLA metrics, route optimisation, push notifications.
- Admin: audit log, global order list, delivery supervision, impersonation, user deletion, broadcast messages, document viewer, scheduled reports, Algeria health map.

## 9. Adapting to the limits of the contract (frontend only)

- **Warehouse IDs for `POST /transfers`** (`/admin/warehouses` is ADMIN only): take them from the `source_warehouse` and `dest_warehouse` objects returned by `GET /transfers`, using the user's `assigned_warehouse.id` to tell which side is theirs. For LOCAL_MGR, offer as source only an RDC already seen as the source of a transfer to that warehouse. If no usable ID is known, hide the request button and show a short explanation.
- **Delivery app:** there is no order-detail or history endpoint. Build the detail from the `/deliveries/assigned` list and show only the summary counters.
- **Admin:** there is no order list. Force-cancel takes a typed order ID, validated as a UUID.
- **Supply requests:** the PDF does not settle the names of the proposed price and delivery date fields in responses. Send the request body exactly as in section 9.12, and read any other names from the live `/openapi.json`.
- **`preferred_lang`:** send lowercase (`fr`, `ar`) as in the examples; accept either case when reading.

## 9bis. Connecting to the real backend

When a module is deployed, remove it from the mocks and compare real responses with the types. The live `/openapi.json` shows what the server actually accepts: if it differs from the PDF, change the frontend types and calls to match it, and note the difference in the README.

## 10. Execution plan

Start in planning mode and show the plan. **Do one phase at a time, then stop and wait for "continue".** After each phase: `npm run lint`, `npm run build`, open in the browser in FR and AR, take screenshots, fix.

| Phase | Content |
|---|---|
| P0 | Scaffold, tooling, tokens, fonts, i18n/RTL, `.env.example` |
| P1 | API client, types, errors, MSW database and seed, auth, role guards |
| P2 | Shared components + `/dev/components` |
| P3 | Storefront: browse |
| P4 | Storefront: cart, checkout, orders |
| P5 | Supplier: registration, products, sub-orders, dashboard |
| P6 | Warehouse: order board, checklist, assign agent |
| P7 | Admin: users, verification, catalogue, warehouses, CSV import |
| **Gate** | Core path works: register → browse → cart from 2 suppliers → checkout → supplier confirms → READY → agent assigned |
| P8 | s13a: inventory, alerts, alternatives, replenishment |
| P9 | s13b: supply requests, RDC, transfers |
| P10 | s13c: delivery app, addresses, notifications, PWA |
| P11 | s13d: rating, settings, analytics, force-cancel, override |
| P12 | Accessibility, responsive checks, tests, README |

Before P10 exists, finish the gate test by calling the mock transition to deliver.

## 11. Acceptance criteria

- Zero TypeScript, lint and console errors; `npm run build` passes.
- Only the endpoints of section 6.3 are called; no out-of-scope feature in the UI.
- Full mock path: checkout → supplier confirms → warehouse PREPARING/READY → assign → start → confirm with the customer's code → customer sees DELIVERED.
- Each role reaches only its own area.
- Loading, empty, error and offline states on every data screen.
- FR and AR complete; axe shows zero serious/critical issues; no horizontal scroll (390–1920 storefront, 1280–1920 dashboards).
- Vitest for money/quantity helpers and API error handling; one Playwright smoke test per role.
- `README.md`: setup, env variables, demo accounts, how to switch mock → real.
