# PROMPT 03 — ZADNA Frontend · Regional Warehouse Dashboard / RDC (Desktop 1440px)

> Coller tel quel dans Antigravity (Agent Manager / Planning mode).
> Joindre aussi : `03_Interface_03_RDC_Documentation_et_Prompt.md` et le PDF « Phase 2 Interface 03 Regional Warehouse (RDC) Reference ».
> À créer dans le même dépôt que le storefront et le portail fournisseur, dossier `/rdc` (ou `apps/rdc`).

```
ROLE
You are a senior React + TypeScript engineer and product designer specialized in dense logistics and warehouse operations dashboards. Build the complete frontend of the "ZADNA | زادنا" REGIONAL DISTRIBUTION CENTER (RDC) DASHBOARD (Desktop 1440px) used by RDC managers and warehouse operators to manage macro-zone stock across 4 regions: Nord (الشمال), Est (الشرق), Ouest (الغرب), Sud (الجنوب). This is the React part of a MERN stack: use a mock API (MSW) now and keep an API layer ready for the Express backend.

SOURCE OF TRUTH
Read first: 03_Interface_03_RDC_Documentation_et_Prompt.md and the attached PDF "Phase 2 Interface 03 Regional Warehouse (RDC) Reference". The PDF wins on conflict. Create a new app in /rdc (or apps/rdc) of the existing monorepo (sibling of /client and /supplier). Reuse the design tokens and Tailwind config from /client (or packages/ui). Do not modify other apps.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind CSS, React Router v6, Zustand, TanStack Query, TanStack Table v8, @dnd-kit (Kanban drag & drop, valid adjacent columns only), React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (stroke 1.75), Recharts (sparklines, fulfillment bars, stock by category), react-dropzone, @react-pdf/renderer (transfer slips), papaparse (CSV), qrcode.react, date-fns, MSW.

DESIGN SYSTEM (STRICT, same as Interfaces 01 & 02, never add colors or fonts)
Deep Olive #354F32 (left sidebar with cream/white text, table headers, primary CTAs) | Fresh Green #6B8E45 (AVAILABLE, RECEIVED, positive deltas, done steps) | Warm Cream #F7F4E9 (page canvas) | White #FFFFFF (cards, 1px border rgba(53,79,50,0.10), radius 12–16px) | Alert Terracotta #C85A32 (OUT_OF_STOCK, URGENT, rejected, destructive) | Amber #D9A21B (LOW_STOCK, REQUESTED, warnings, variance flags) | Blue-Slate #4A6A82 (IN_TRANSIT, RESERVED) | Heritage Earth Brown #A4774E (optional origin tags) | Charcoal #252A24 (text and tabular figures).
Fonts: Sora 700/600 (headings, KPI numbers, wordmark), Inter 400/500 (body, tables, forms), IBM Plex Sans Arabic (AR/RTL).
Scale: H1 28/36, H2 22/30, H3 17/24, Body 14/20, Table 13/18, Caption 12/16. 8pt grid. Layout: 248px sidebar (collapsible to 72px), 64px top context header, fluid 12-col content area, 20px gutters, 24px page padding. Table row 48px (compact 40px toggle), header 40px. Tabular numbers right-aligned. Lucide icons 1.75px (18–20px). WCAG AA. Status is NEVER conveyed by color alone: always icon + text.

DYNAMIC & ATTRACTIVE UI (must stay inside the design system)
1. SHADOWS: rest 0 2px 8px rgba(37,42,36,0.06) + 1px border; interactive hover 0 10px 24px rgba(37,42,36,0.12) + translateY(-2px); overlays 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08).
2. INTERACTIVE BUTTONS: Primary (Olive), Secondary (outline), Ghost, Destructive (Terracotta), Icon-only. States: default, hover, pressed (scale 0.98), focus (2px Olive ring, 2px offset), disabled, loading, success. Minimum 40px target height for frequent actions.
3. MICRO-INTERACTIONS (150–200ms ease-out): KPI count-up; stock bars animate on load; live green flash on inventory increase / amber flash on decrease; Kanban drag lift + drop settle; drawer slides in (right in LTR, left in RTL); toasts stack; skeleton shimmer cream to white. Full prefers-reduced-motion fallback.
4. HERITAGE BACKGROUND (subtle, operational): <HeritageBackground/> with black line-art at 4–6% opacity (zellij, dates/olive branches) ONLY in sidebar footer, page header strips and empty states. NEVER behind tables, forms, checklists or buttons.
5. Keyboard: "/" focuses search, "A" approves / "R" rejects focused request row, Ctrl/Cmd+K quick jump, Esc closes drawers/modals, focus trap in overlays.

THE 13 CORE COMPONENTS (build first, showcase at /dev/components)
1 StatusPill (Stock: AVAILABLE, LOW_STOCK, OUT_OF_STOCK · Shipments/Transfers: REQUESTED, APPROVED, IN_TRANSIT, RECEIVED · Reservation: RESERVED · Priority: URGENT, NORMAL) · 2 KpiCard (icon chip, label, Sora number, unit, delta arrow, sparkline) · 3 StockBar (segmented Available Green / Reserved Blue-Slate / Incoming hatched Blue-Slate vs Min Threshold marker) · 4 DataTable (Olive header, sticky, sortable, density comfortable/compact, checkboxes, row actions) · 5 QuantityComparisonCell (Proposed vs Actual + variance chip 0 Green / within ±2% Amber / outside Terracotta) · 6 RegionChip + RoleSwitcherBadge ("RDC Est — الشرق" with locked RDCs) · 7 KanbanCard & Column · 8 AlertCard (Amber/Terracotta) · 9 HorizontalStepper (4 steps: REQUESTED → APPROVED → IN_TRANSIT → RECEIVED) · 10 FormControls (3-state QA checklist, number+unit, date/time, dropzone) · 11 Buttons · 12 Modal, RightDrawer (520px), Toast, ConfirmDialog, EmptyState, Skeleton · 13 LiveSyncIndicator (synced Green dot / syncing spinner / offline Terracotta).

STOCK MODEL & BUSINESS LOGIC (implement in lib/stock.ts as single source of truth)
- Available Qty = on-hand allocatable; Reserved Qty = locked for approved local requests/transfers; Incoming Qty = IN_TRANSIT from suppliers or other RDCs; Min Threshold = safety level.
- Status rule: OUT_OF_STOCK if Available = 0; LOW_STOCK if Available ≤ Min Threshold; otherwise AVAILABLE.
- Movement types (Audit Ledger): SUPPLY_IN · RESERVE · RELEASE · TRANSFER_OUT · TRANSFER_IN · ADJUSTMENT (reason code: casse, péremption, erreur de comptage, retour).
- QA Reception: variance tolerance configurable in Settings (default ±2%). "Quality Approved" master toggle is locked if any checklist item is "Non conforme". Discrepancy note becomes required when variance > ±2% or quality not approved. Validate executes SUPPLY_IN.
- Local Request Approval: partial approval allowed, moves request to APPROVED and writes RESERVE. Reject requires reason + confirm dialog.
- Transfers Kanban: drag & drop valid adjacent columns only (invalid drops snap back with tooltip). Destructive/stock-affecting actions require confirm dialog stating quantity impact.

THE 10 SCREENS (1440px, FR LTR + AR RTL)
01 TOP CONTEXT HEADER & LEFT SIDEBAR: 248px Olive sidebar (collapsible 72px) with 10 links in order (Dashboard, Incoming Supplies + count, QA Reception, Regional Inventory, Local WH Requests + count + urgent dot, Smart Distribution, Transfers Pipeline, Stock Alerts + red count, Audit Ledger, Settings), FR|AR toggle, user menu, AR slogan «بلادنا غنية بخيراتها، وزادنا يجمعها ليك». 64px top header: role switcher "RDC Est — الشرق" (other RDCs locked), quick search (/), live sync pill, bell, clock.
02 RDC OVERVIEW DASHBOARD: page header + date selector + Export; urgent strip (Terracotta tint); 4 KPI cards (Total Regional Stock, Incoming Supplier Shipments + ETA, Pending Local Requests + urgent, Low-Stock Alerts); regional zone fulfillment summary for 10 Est wilayas (Constantine, Annaba, Batna, Biskra, Sétif, Skikda, Guelma, Tébessa, Jijel, Mila); "Réceptions du jour" (next 5); "Activité récente" (last 6 ledger events); stock-by-category chart.
03 INCOMING SUPPLIER SHIPMENTS QUEUE: toolbar (search, filters, Table/Timeline toggle); IN_TRANSIT shipments (REQ-2398, supplier, product FR/AR, proposed qty, ETA countdown / late pinned Terracotta, vehicle plate, driver click-to-call, "Start QA Reception"); bulk "Marquer arrivé"; right quick-view drawer.
04 QA RECEPTION & VERIFICATION: large 2-pane modal/screen with stepper (Arrivée → Contrôle → Validation). Left: Proposed vs Actual qty, live variance chip (±2%), lot breakdown. Right: 6-item 3-state quality checklist (Conforme / Non conforme / N/A, comment/photo if non-conforming), locked Quality Approved toggle, discrepancy note. Footer: Annuler / Refuser la livraison / "Validate & Release to Stock (SUPPLY_IN)" + success summary.
05 REGIONAL INVENTORY MATRIX: summary chips, sync indicator, Export CSV, filters + "Low stock only" + density switch. Table: SKU, Product FR/AR + origin tag, Available, Reserved, Incoming, Min Threshold, Status pill, StockBar. Expandable row: lots (expiry/qty), last 5 movements, actions (transfer, supplier replenish, adjust stock with reason). Live cell flash on update.
06 LOCAL WH REPLENISHMENT REQUESTS QUEUE: tabs (En attente · Approuvées · Rejetées), Urgent first. Columns: Request ID, Local WH ("Entrepôt Annaba - 23"), Product, Requested Qty, Local stock, RDC Available Qty (Green/Terracotta), Priority badge, Approve (popover partial qty → RESERVE) / Reject (reason required). Bulk approve NORMAL only.
07 SMART DISTRIBUTION PLANNER: searchable product selector, 7/14-day horizon, mode (Proportionnelle / Priorité ruptures / Manuel). Coverage gauge, horizontal paired-bar chart Demand vs Proposed Allocation per wilaya, editable allocation table, fairness indicator + "Rééquilibrer automatiquement", live remaining-stock meter, "Créer les transferts (N)".
08 TRANSFERS PIPELINE: Kanban / Table toggle. Columns: REQUESTED → APPROVED → IN_TRANSIT → RECEIVED with count & total qty. Card: TRF ID, origin → destination, qty, type (Régional→Local / Inter-régional), priority, ETA, status action ("Marquer expédié TRANSFER_OUT"). 520px right detail drawer with stepper, route, vehicle/driver, timeline.
09 STOCK ALERTS CENTER: summary (Critical Terracotta / Warning Amber / Resolved Green). Grouped alert cards with threshold gauge, forecasted stock-out, shortcuts ("Demander un transfert inter-régional" modal with suggested source RDC, "Demander un réapprovisionnement fournisseur", "Ignorer 24 h", "Marquer comme résolu").
10 IMMUTABLE AUDIT MOVEMENT LEDGER: "Immuable" lock badge, read-only (zero edit/delete). Filters (movement type, SKU, user, RDC, date/time, ref ID) + CSV/PDF export. Chronological table newest first: timestamp (seconds), type tag, SKU/product, qty (+/-), balance after, origin/destination, clickable ref, user, reason. Row expansion: before/after values, device/IP, linked records.

BILINGUAL / RTL
Toggle sets <html lang dir>. In AR: sidebar right, drawers left, steppers & Kanban right-to-left, chevrons & origin→destination arrows flipped, table columns reversed. IBM Plex Sans Arabic, Western digits, Latin IDs/SKUs/plates forced LTR via <Ltr> component. Regions shown as "Nord — الشمال", "Est — الشرق", "Ouest — الغرب", "Sud — الجنوب" in both modes.

MOCK DATA (real Algerian content, in MSW)
Context: RDC Est, Constantine (El Khroub), manager Samir Bouzid. Incoming: REQ-2398 Dattes Deglet Nour (500 kg, Coopérative El Amel, Biskra, plate 12345 118 07, ETA 14:30), REQ-2404 Huile d'olive (200 u., Béjaïa), REQ-2411 Tomates fraîches (1 200 kg, Mostaganem, late). Inventory: Dattes (Avail 2 400 kg, Res 380, Inc 500, Min 600), Huile d'olive (Avail 140 u., Res 60, Inc 200, Min 150, LOW_STOCK), Miel de jujubier (Avail 0, Min 100, OUT_OF_STOCK), Lben (Avail 900 u., Min 300). Requests: Entrepôt Annaba - 23 (300 kg tomatoes, Urgent), Sétif - 19 (80 u. huile, Normal), Skikda - 21 (120 kg dattes, Normal). Transfers: TRF-3102 RDC Est → Annaba 23 (300 kg, IN_TRANSIT), TRF-3095 RDC Ouest → RDC Est (150 u. huile, APPROVED). Ledger: 09:42:11 SUPPLY_IN +500 kg Dattes; 10:05:03 RESERVE -300 kg Tomates; 11:20:47 TRANSFER_OUT -300 kg Tomates; 12:01:30 ADJUSTMENT -4 kg Lben (casse).

WORKFLOW (Planning mode; build, check console, open at 1440px FR then AR, screenshots, fix)
Phase 1 foundations (Vite, tokens, fonts, i18n/RTL, MSW, stock.ts) → Phase 2 the 13 components + /dev/components → Phase 3 Sidebar + TopContextHeader + Overview Dashboard → Phase 4 Incoming Queue + QA Reception modal (SUPPLY_IN) → Phase 5 Regional Inventory Matrix + Stock Alerts → Phase 6 Local Requests Queue + Smart Distribution Planner → Phase 7 Transfers Pipeline Kanban/Table + 520px drawer → Phase 8 Immutable Audit Ledger + Settings + UI states + a11y polish. End with a walkthrough artifact.

ACCEPTANCE CRITERIA
- npm run dev runs with zero console errors; npm run build passes with zero TypeScript errors.
- Full prototype flow works on mock data: Incoming Queue → Start QA Reception → Validate & Release (SUPPLY_IN) → Inventory (updated Available Qty) → Local Requests (Approve) → Transfer Pipeline (REQUESTED → APPROVED → IN_TRANSIT → RECEIVED) → Ledger entry.
- Only token colors used; Blue-Slate #4A6A82 strictly for IN_TRANSIT & RESERVED.
- Audit Ledger has zero edit/delete actions.
- AR mode fully mirrored, Latin IDs/SKUs forced LTR; axe zero serious/critical violations; no horizontal scroll at 1280, 1440, 1920.
```

## Conseils d'utilisation

- Lancer dans le même workspace que `/client` et `/supplier`, sans modifier ces dossiers.
- Valider chaque phase avec des captures en `1440px`, FR puis AR.
- Une fois le backend Express prêt : « Replace MSW handlers with real calls using `VITE_API_URL` ».