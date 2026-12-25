# Frontend Integration Guide — PanierLocal x ZADNA OS API v1

## 1. Base URL, Versioning & Environment Variables
- **Base URL:** `${VITE_API_URL}/api/v1` (e.g. `http://localhost:8000/api/v1`)
- **Env Vars:** `VITE_API_URL` (no trailing slash), `VITE_USE_MOCKS` (`"true"` / `"false"`).

## 2. Authentication Flow & Role Redirects
- `POST /api/v1/auth/register` (`CUSTOMER` or `SUPPLIER` only) -> `201 Created` `{ access_token, token_type: "bearer", expires_in: 7200, user }`.
- `POST /api/v1/auth/login` -> `200 OK` `{ access_token, token_type, expires_in, user }`.
- Send `Authorization: Bearer <access_token>`. Token TTL is 120 minutes (no refresh token); on any `401`, clear token and redirect to `/login`.
- **Role Home Redirects:** `CUSTOMER` -> `/`, `SUPPLIER` -> `/supplier`, `LOCAL_MGR` -> `/warehouse`, `REGIONAL_MGR` -> `/rdc`, `DELIVERY_AGENT` -> `/delivery`, `ADMIN` -> `/admin`.

## 3. Unified Error Envelope & Error Codes (Section 9.2)
Every error response returns `{ "error": { "code": "...", "message": "...", "details": ... } }`. Branch on `error.code`.
| HTTP | Code | UI Handling |
|---|---|---|
| 400 | `BAD_REQUEST` | Toast + verify request body / `Idempotency-Key` |
| 401 | `NOT_AUTHENTICATED` / `TOKEN_EXPIRED` | Clear token, redirect to `/login` |
| 401 | `INVALID_CREDENTIALS` | Inline login error |
| 403 | `FORBIDDEN` | Access denied / pending verification state |
| 404 | `NOT_FOUND` / `WILAYA_NOT_SERVED` | Not Found or prompt served wilaya |
| 409 | `INSUFFICIENT_STOCK` | Highlight `details[].product_id` available qty |
| 409 | `ILLEGAL_TRANSITION` / `STATE_CONFLICT` | Refetch entity & re-render `allowed_transitions` |
| 409 | `CART_EMPTY` / `CART_WILAYA_MISMATCH` / `DUPLICATE` | Prompt user accordingly |
| 422 | `VALIDATION_ERROR` / `INVALID_QUANTITY` / `INVALID_DELIVERY_CODE` | Inline field error |
| 429 | `RATE_LIMITED` | Disable login for `details.retry_after_seconds` |
| 500 | `INTERNAL_ERROR` | Generic error + `X-Request-ID` |

## 4. Global Conventions
- Pagination: `{ items, page, page_size, total }`.
- Money/Quantities: JSON strings (`"120.00"`, `"1.500"`). No JS float math.
- Timestamps: ISO 8601 UTC (`...Z`), display in `Africa/Algiers` (`UTC+1`).
- Bilingual FR/AR: use `name_ar` / RTL when `preferred_lang === "ar"`.
- Checkout Idempotency: send `Idempotency-Key: crypto.randomUUID()`.

## 5. Complete 78-Endpoint Reference by Interface
- **Storefront (Customer):** `GET /health`, `POST /auth/{register,login}`, `GET /auth/me`, `GET /wilayas`, `GET /categories`, `GET /catalog`, `GET /catalog/{product_id}`, `GET /catalog/{product_id}/alternatives`, `GET/DELETE /cart`, `PUT /cart/items`, `DELETE /cart/items/{product_id}`, `POST /orders`, `GET /orders/my`, `GET /orders/{order_id}`, `POST /sub-orders/{sub_order_id}/transitions`, `POST /orders/{order_id}/rating`, `GET/POST/PATCH/DELETE /addresses`, `GET /notifications`, `PATCH /notifications/{notification_id}/read`.
- **Supplier Portal:** `GET /suppliers/dashboard`, `GET/POST/PATCH/DELETE /suppliers/products`, `GET /suppliers/sub-orders`, `GET/POST /suppliers/supply-requests`, `POST /suppliers/supply-requests/{supply_id}/dispatch`.
- **Local Warehouse (`LOCAL_MGR`):** `GET /warehouse/orders`, `GET /warehouse/agents`, `POST /orders/{order_id}/assign-agent`, `GET /warehouse/inventory`, `POST /warehouse/inventory/adjust`, `GET /alerts`, `GET/POST /transfers`, `PATCH /transfers/{transfer_id}/{receive,cancel}`.
- **Regional DC (`REGIONAL_MGR`):** `GET /rdc/supplies`, `POST /rdc/supplies/{supply_id}/{approve,reject,receive}`, `GET /warehouse/inventory`, `POST /warehouse/inventory/adjust`, `GET /alerts`, `GET/POST /transfers`, `PATCH /transfers/{transfer_id}/{approve,dispatch,receive,reject,cancel}`.
- **Delivery App (`DELIVERY_AGENT`):** `GET /deliveries/assigned`, `POST /deliveries/{order_id}/{start,confirm,fail}`, `PATCH /deliveries/availability`, `GET /deliveries/summary`.
- **Admin Console (`ADMIN`):** `GET/POST/PATCH /admin/users`, `POST /admin/suppliers/{supplier_id}/verify`, `POST /admin/seasonal-produce/import`, `GET/PATCH /admin/products`, `GET/POST/PATCH/DELETE /admin/categories`, `GET/PATCH /admin/wilayas`, `GET/POST/PATCH /admin/warehouses`, `POST /admin/replenishment/run`, `GET/PATCH /admin/settings`, `POST /admin/orders/{order_id}/force-cancel`, `POST /admin/transfers/override`, `GET /admin/analytics`.

## 6. Screen-by-Screen Wiring
- Render sub-order action buttons strictly from `sub_order.allowed_transitions`.
- Poll `GET /notifications?unread=true` every 30-60s.

## 7. TypeScript DTOs & 8. Typed Fetch Client
```ts
export interface ErrorEnvelope { error: { code: string; message: string; details: unknown }; }
export interface PaginationEnvelope<T> { items: T[]; page: number; page_size: number; total: number; }
const BASE = `${import.meta.env.VITE_API_URL}/api/v1`;
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("pl_token");
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (res.status === 204) return undefined as T;
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401) { localStorage.removeItem("pl_token"); window.location.href = "/login"; }
    throw data;
  }
  return data as T;
}
```

## 9. MSW Mock States & 10. Happy-Path Smoke Test (`curl`)
Mock `IN_STOCK`, `COMING_SOON`, `UNAVAILABLE`, anti-gaspi (`-40%`), multi-supplier order, and error codes from Section 3.
```bash
HOST=http://localhost:8000
API=$HOST/api/v1
curl -s $HOST/health                      # liveness check is at the service root

TOKEN=$(curl -s -X POST $API/auth/login -H "Content-Type: application/json" \
  -d '{"email":"customer@demo.dz","password":"DemoPass123!"}' | jq -r .access_token)

PID=$(curl -s "$API/catalog?wilaya=16" | jq -r '.items[0].id')

curl -s -X PUT $API/cart/items -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"product_id\":\"$PID\",\"quantity\":\"1.000\",\"wilaya_code\":16}"

curl -s -X POST $API/orders -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -H "Idempotency-Key: smoke-$(uuidgen)" \
  -d '{"delivery_address":"Rue Didouche Mourad, Alger","delivery_phone":"0550000009","payment_method":"COD"}'
```
Catalogue query parameters (contract 9.4): `wilaya` (required), `category` (slug), `q`, `in_season`, `antigaspi`, `page`, `page_size`.

## 11. Demo Accounts & Render Cold-Start & 12. Contract Policy
- Demo password: `DemoPass123!` (`customer@demo.dz`, `supplier1@demo.dz`, `supplier2@demo.dz`, `supplier3@demo.dz`, `local.alger@demo.dz`, `regional.north@demo.dz`, `agent@demo.dz`, `admin@demo.dz`).
- Show a "Waking up server..." banner if `GET /health` takes >3s on Render free tier.
- Coordinate any contract changes with `docs/openapi.json` and this file.
