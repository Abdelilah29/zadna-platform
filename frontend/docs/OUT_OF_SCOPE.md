# ZADNA | زادنا — Out-of-Scope Features (`docs/OUT_OF_SCOPE.md`)

Per **Master Prompt §8** and the **Backend Reference & API Contract v1** (`PanierLocal_ZADNA_Backend_Reference_v1.pdf`), the following features are **not supported by the FastAPI + PostgreSQL backend contract**.

In accordance with the project's fidelity rule (rubric 3.2), none of these features are built — not even as mock screens, disabled buttons, or "coming soon" placeholders.

## Customer Storefront
- Promo codes / coupons
- Loyalty points ("Baraka Zadna")
- Favorites / wishlist
- 15-minute cart stock reservation countdown
- Delivery time slots picker
- Live GPS tracking map
- Photo reviews ("Achat vérifié")
- "Notify me" back-in-stock bell / subscriptions
- Weekly basket subscriptions
- Standalone producer profile pages
- Password reset / forgot password flow
- Profile editing (profile is read-only)
- Voice search / floating WhatsApp button / Ramadan banner (not in contract)

## Supplier Portal
- Document upload (RC, Carte fellah, NIF, NIS, Bio/ISO) and RIB 20-digit bank details
- `Pending` / `Rejected` supplier verification states (contract only has boolean `is_verified`)
- Editing or cancelling an existing supply request
- Market price range indicator
- Driver name field on dispatch (`delivery_info` only carries `date` and `vehicle`)
- Server-side ZIP export of receipts (history provides client-side PDF receipt + CSV only)

## Local Warehouse & RDC
- Live stock visibility of other warehouses in a cascade view
- Demand-based smart distribution planner
- Movement ledger / immutable audit ledger screen
- Lots & expiry dates (FEFO) tracking
- Snooze or manual resolve of alerts (alerts resolve automatically)
- Cycle count sessions
- Fleet / truck management screens beyond transfer fields

## Delivery Agent App (Livreur)
- Delivery history screen (only summary counters exist on `/deliveries/summary`)
- Vehicle, plate, and insurance/inspection management screens
- SLA metrics / punctuality rings
- Route optimisation
- Push notifications
- Change calculator / swipe-to-confirm / sun mode (only required offline queue for `start` and `fail`, `confirm` online-only)

## Admin Console
- Immutable audit & security log
- Global order list & delivery supervision
- User impersonation
- User deletion (only activate/deactivate via `is_active`)
- Broadcast messages / escalation assignment
- Supplier document viewer / NIF-RIB duplicate detection
- Scheduled reports
- Interactive Algeria health map (Leaflet is used **only** for fixed coordinates of warehouses)

## Notes from `ui-figma/` Visual Audit
The following elements appear in `ui-figma/` reference PNGs but are intentionally omitted when building the interfaces:
- Storefront Mobile: notification bell icon on `COMING_SOON` product cards.
- Delivery App: `Historique` bottom navigation tab and 4-digit delivery code (contract uses **6 alphanumeric characters**).
- RDC: `Smart Distribution` and `Audit Ledger` sidebar links.
- Supplier: `Verification & Registration` document/RIB upload step and `Edit/Cancel` supply request actions.
- Admin: `Audit Log`, `Orders & Deliveries Supervision`, `Notifications & Escalations`, and `58-Wilaya` Algeria health map.
