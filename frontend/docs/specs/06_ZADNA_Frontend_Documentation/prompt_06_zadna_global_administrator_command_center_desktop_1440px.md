# PROMPT 06 — ZADNA Frontend · Global Administrator Command Center (Desktop 1440px)

> Coller tel quel dans Antigravity (Agent Manager / Planning mode).
> Joindre aussi : `6_Interface_06_Admin_Command_Center_Documentation_et_Prompt.md` et le PDF « Phase 2 Interface 06 Global Administrator Command Center Reference ».
> À créer dans le même dépôt que les autres apps, dossier `/admin` (ou `apps/admin`).

```
ROLE
You are a senior React + TypeScript engineer and product designer specialized in executive command-center dashboards and data-dense admin software. Build the complete frontend of the "ZADNA | زادنا" GLOBAL ADMINISTRATOR COMMAND CENTER (Desktop 1440px) used to supervise the entire Algerian marketplace in real time: all 58 wilayas, 4 regional hubs (RDC Nord, Est, Ouest, Sud), local warehouses, inventory movements, orders, deliveries, suppliers, and RBAC users. This is the React part of a MERN stack: use MSW now and keep an API layer ready for Express.

SOURCE OF TRUTH
Read first: 6_Interface_06_Admin_Command_Center_Documentation_et_Prompt.md and the attached PDF "Phase 2 Interface 06 Global Administrator Command Center Reference". The PDF wins on conflict. Create a new app in /admin (or apps/admin). Reuse design tokens and Tailwind config from /client (or packages/ui). Do not modify other apps.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind CSS, React Router v6, Zustand, TanStack Query, TanStack Table v8, @dnd-kit (Kanban & draggable widgets), React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (stroke 1.75), Recharts (analytics charts), d3-geo (Algeria map), @react-pdf/renderer (reports/exports), papaparse (CSV), cmdk (Ctrl+K command palette), react-hotkeys-hook, date-fns, MSW.

DESIGN SYSTEM (STRICT, same as Interfaces 01–05, never add colors or fonts)
Deep Olive #354F32 (left sidebar, headers, table headers, primary CTAs) | Fresh Green #6B8E45 (healthy indicators, AVAILABLE, positive deltas) | Warm Cream #F7F4E9 (page canvas) | White #FFFFFF (cards/modules, 1px border rgba(53,79,50,0.10), radius 12–16px) | Heritage Earth Brown #A4774E (regional/terroir data, origin tags, secondary chart series) | Alert Terracotta #C85A32 (critical stockout, shortage alerts, REJECTED, ADMIN_OVERRIDE, destructive) | Amber #D9A21B (LOW_STOCK, REQUESTED, pending, warnings) | Blue-Slate #4A6A82 (IN_TRANSIT, RESERVED, OUT_FOR_DELIVERY) | Charcoal #252A24 (text and tabular figures).
CHARTS RULE: base palette strictly Olive, Green, Earth Brown, Cream tints. Terracotta and Amber are reserved ONLY to flag problems.
Fonts: Sora 700/600 (headings, KPIs, chart titles, wordmark), Inter 400/500 (body, tables, forms), IBM Plex Sans Arabic (AR/RTL).
Scale: H1 28/36, H2 22/30, H3 17/24, Body 14/20, Table 13/18, Caption 12/16. 8pt grid. Layout: 256px sidebar (collapsible 72px), 64px top bar, 12-col fluid grid, 20px gutters, 24px page padding. Table row 48px (compact 40px), header 40px. Tabular numbers formatted "12 450 000 DA" (FR) / "12 450 000 د.ج" (AR). Lucide 1.75px icons. WCAG AA. Status NEVER by color alone.

DYNAMIC & ATTRACTIVE UI (inside the design system)
1. SHADOWS: rest 0 2px 8px rgba(37,42,36,0.06) + border; interactive hover 0 10px 24px rgba(37,42,36,0.12) + translateY(-2px); overlays 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08).
2. BUTTONS: Primary (Olive), Secondary (outline), Ghost, Destructive (Terracotta), Icon-only × default, hover, pressed (scale 0.98), focus (2px Olive ring), disabled, loading.
3. MICRO-INTERACTIONS (150–200ms ease-out): KPI count-up; chart draw-in; live feed items slide in (pausable); critical node pulse on network diagram; drawer slides in (right in LTR, left in RTL); Kanban lift/drop; skeleton shimmer. prefers-reduced-motion fallback.
4. HERITAGE BACKGROUND: subtle monochrome line-art 4–6% opacity ONLY in sidebar footer, page header strips and empty states. Never behind tables, charts, forms or buttons.
5. Keyboard: Ctrl/Cmd+K command palette (search orders, SKUs, users, suppliers, warehouses), "/" search, G then D Dashboard, G then I Inventory, Esc closes overlays.

THE 13 CORE COMPONENTS (build first, showcase at /dev/components)
1 StatusPill (Stock, Requests/Transfers, Orders, Accounts, Priority) · 2 KpiCard (icon chip, Sora number, unit, delta arrow, sparkline) · 3 DataTable (Olive sticky header, sort, column visibility, saved views, density toggle, bulk bar, pagination) · 4 NetworkDiagram (4 RDC hubs + local wilaya nodes colored by health) · 5 HealthIndicator (dot + label) · 6 ChartStyles (minimalist line/bar/stacked/donut + "Voir les données" table toggle) · 7 AlertFeedItem · 8 RoleTag (6 roles with distinct icons) · 9 FormControls (bilingual FR/AR field pair, searchable/multi select, date range, toggle, slider) · 10 DocumentViewer (PDF/image preview with zoom, rotate, download, checklist) · 11 Modal, RightDrawer (520px), ConfirmTypedDialog (typed "OVERRIDE" / "ADMIN"), CommandPalette, Toast, EmptyState, Skeleton · 12 Buttons · 13 LiveSyncPill (synced / syncing / degraded).

DOMAIN MODEL, RBAC & EMERGENCY OVERRIDE (lib/admin.ts)
- Hierarchy: 58 wilayas → each served by 1 Local Warehouse with parent_rdc_id → 1 of 4 RDCs (Nord, Est, Ouest, Sud) ← Suppliers.
- Shared ledger movement types: SUPPLY_IN · TRANSFER_OUT · TRANSFER_IN · RESERVE · RELEASE · SALE_OUT · ADJUSTMENT · ADMIN_OVERRIDE (flagged Terracotta).
- RBAC (6 roles): Client · Supplier · RDC Manager · Local WH Manager · Livreur · Admin. Promoting a user to Admin requires typed "ADMIN". Suspending a Livreur with active deliveries shows a warning with affected count.
- Emergency Override (Admin only): bypasses approval queue (created as APPROVED), writes ADMIN_OVERRIDE movement, notifies both warehouse managers, requires reason + typed "OVERRIDE", always visible in Audit Log.

THE 14 SCREENS (1440px, FR LTR + AR RTL)
01 PERSISTENT LEFT SIDEBAR & TOP BAR: 256px Olive sidebar (collapsible 72px), 11 main links (Dashboard, Users & RBAC, Suppliers + pending badge, Products & Categories, Wilayas 58 & Warehouses, Global Inventory, Transfers + urgent dot, Orders, Deliveries, Analytics & Reports, System Settings) + 2 secondary (Audit & Security Log, Notifications & Escalations + badge), FR|AR toggle, user menu, AR slogan «بلادنا غنية بخيراتها، وزادنا يجمعها ليك». 64px top bar: breadcrumb, Ctrl+K palette, live sync pill, bell, "Actions rapides".
02 GLOBAL OVERVIEW DASHBOARD: 4 KPI cards (Active Orders 1 842, Total Stock Value 148 600 000 DA, Pending Transfers 37 / 6 urgent, Active Deliveries 214 / 186 online). Hero Regional Network Diagram (4 RDC hubs + local wilayas colored by health, clickable side panel, metric toggle). Right-column live Smart Replenishment / Shortage Alert Feed. Orders volume line, top 5 wilayas at risk, supplier pipeline.
03 USERS & RBAC ROLES MANAGER: 6 role summary cards (click to filter), users table (scope, status toggle, impersonate warning, suspend/delete), role assignment modal (radio cards, scope picker, read-only permissions preview, typed "ADMIN" confirm), Permissions matrix tab.
04 SUPPLIER APPROVAL QUEUE: tabs with counts (En attente · Approuvés · Rejetés · Suspendus). 40/60 split: queue list left / review pane right (company info, document viewer with checklist for RC/NIF/certifications/RIB, masked RIB with logged "Révéler", duplicate NIF/RIB check). Actions: Approuver / Demander des corrections / Rejeter.
05 MASTER BILINGUAL PRODUCT CATALOG: left category tree + right FR/AR product table (SKU, seasonality 12-month bar, Anti-Gaspi -40% chip, missing translation Amber chip). 520px edit drawer with side-by-side FR/AR fields + Anti-Gaspi pricing rules panel (live struck-price preview "1 250 DA" → "750 DA").
06 58-WILAYA & WAREHOUSE HIERARCHY: chips (58 wilayas, 4 RDCs, unmapped in Terracotta), Table / Map / Tree toggle. Map uses abstract Algeria geography (NOT mirrored in RTL). Reassign parent_rdc_id drawer with impact preview (e.g., Biskra Est ↔ Sud). "Cohérence du réseau" validation (58/58 mapped, zero orphans).
07 GLOBAL INVENTORY UNIFIED MATRIX: summary chips, live sync pill, CSV export, multi-level filters (Level, Region, Wilaya, Warehouse, Low stock only), group-by product or warehouse, SKU network bar across 4 RDCs, Emergency transfer / View movements / Adjust stock.
08 TRANSFERS & EMERGENCY OVERRIDE: Kanban (REQUESTED → APPROVED → IN_TRANSIT → RECEIVED) / Table toggle, 520px drawer. Terracotta "Emergency Override Transfer" modal: red header warning, source/destination stock & ETA selector, before/after impact preview, mandatory reason, typed "OVERRIDE" confirmation → APPROVED with override flag.
09 GLOBAL ORDER & DELIVERY SUPERVISION: tabs (Commandes · Livraisons · Livreurs), SLA strip + heat bar, Cancel order (reason + confirm), Reassign livreur/warehouse, 520px order detail drawer with 6-step stepper.
10 ANALYTICS & REPORTS: date range (7j/30j/90j), comparison toggle, PDF/CSV export, scheduled reports. Charts: Top 15 wilayas bar chart, Stockout frequency line (52 → 32/week, -38%), Supplier fulfillment bullet chart, category donut. Accessible "Voir les données" table toggle on each chart.
11 SYSTEM SETTINGS: left nav (Seuils globaux ±2%/±5%, Notifications, Localisation FR/AR, Cascade, Livraison/SLA, Sécurité), sticky save bar with change summary modal, logged to Audit Log.
12 GLOBAL AUDIT & SECURITY LOG: "Immuable" lock badge, read-only (zero edit/delete). Tabs: Mouvements de stock (ADMIN_OVERRIDE highlighted Terracotta) & Actions administratives. Filters, CSV/PDF export, expandable before/after diff & IP/device.
13 NOTIFICATIONS & ESCALATIONS CENTER: tabs (Escalations · Système · Toutes), escalation cards (total stockout, transfer stuck >24h, SLA cluster, degraded sync), owner picker, quick actions + bilingual FR/AR broadcast composer.
14 UI STATES: dedicated frames for Empty states (healthy network, empty queues), loading skeletons, error/degraded-sync banners, "Accès restreint" page, critical confirm dialogs (typed confirm), toasts.

BILINGUAL / RTL
Toggle sets <html lang dir>. In AR: sidebar right, drawers left, steppers/Kanban right-to-left, chevrons mirrored. IBM Plex Sans Arabic, Western digits, Latin IDs/SKUs/emails/plates forced LTR via <Ltr>. Network diagram & Algeria map are NOT mirrored (preserve geography). Bilingual product fields keep AR RTL and FR LTR in both modes.

MOCK DATA (real Algerian content, in MSW)
Admin: Nadia Cherif. KPIs: 1 842 active orders, 148 600 000 DA stock value, 37 pending transfers (6 urgent), 214 active deliveries (186 online livreurs). RDCs: Nord (Alger, Rouiba), Est (Constantine, El Khroub), Ouest (Oran, Es Sénia), Sud (Ouargla). All 58 wilayas mapped. Override example: Tomates fraîches, 400 kg, RDC Nord → Entrepôt Tébessa - 12 ("Rupture imminente"). Alerts: Miel de jujubier Tébessa - 12 (0 kg), Huile d'olive Sétif - 19 (12/50 u.). Suppliers pending: Coopérative Tamda (Béjaïa, 4/4 docs, 52 h), Ferme Ouled Salah (Mostaganem, 3/4 docs). Analytics: stockouts 52 → 32/week (-38%).

WORKFLOW (Planning mode; build, check console, open at 1440px FR then AR, screenshots, fix)
P1 shell + tokens + RBAC guard + Ctrl+K palette → P2 13 components + /dev/components → P3 Sidebar/TopBar + Overview + NetworkDiagram → P4 Inventory Matrix + Transfers + Emergency Override + Audit Log → P5 Users/RBAC + Supplier Queue → P6 Catalog + 58-Wilaya Hierarchy → P7 Orders/Deliveries Supervision → P8 Analytics + Settings + Notifications → P9 UI States, a11y, polish. End with a walkthrough artifact.

ACCEPTANCE CRITERIA
- npm run dev runs with zero console errors; npm run build passes with zero TypeScript errors.
- Flow 1: Dashboard (shortage alert) → Global Inventory → Transfers → Emergency Override (typed "OVERRIDE", APPROVED) → Audit Log (ADMIN_OVERRIDE) → Notifications.
- Flow 2: Supplier Queue → Approve → Catalog (Anti-Gaspi -40%) → Wilaya Hierarchy (reassign impact preview).
- Charts use only Olive/Green/Earth Brown/Cream; Terracotta/Amber only for alerts.
- Audit Log strictly read-only; Algeria map not mirrored in AR; axe zero serious/critical; no horizontal scroll at 1280/1440/1920.
```

## Conseils d'utilisation

- Lancer dans le même workspace que `/client`, `/supplier`, `/rdc`, `/warehouse` et `/driver`, sans modifier ces dossiers.
- Valider chaque phase avec des captures en `1440px`, FR puis AR.