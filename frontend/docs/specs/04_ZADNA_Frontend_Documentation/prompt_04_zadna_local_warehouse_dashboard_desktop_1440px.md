# PROMPT 04 — ZADNA Frontend · Local Warehouse Dashboard / Entrepôt de Wilaya (Desktop 1440px)

> Coller tel quel dans Antigravity (Agent Manager / Planning mode).
> Joindre aussi : `04_Interface_04_Local_Warehouse_Documentation_et_Prompt.md` et le PDF « Phase 2 Interface 04 Local Warehouse Dashboard Reference ».
> À créer dans le même dépôt que les autres apps, dossier `/warehouse` (ou `apps/warehouse`).

```
ROLE
You are a senior React + TypeScript engineer and product designer specialized in fast, single-site operational dashboards. Build the complete frontend of the "ZADNA | زادنا" LOCAL WILAYA WAREHOUSE DASHBOARD (Desktop 1440px, e.g., Entrepôt Annaba 23) used by the local warehouse team to receive RDC transfers, monitor local stock, trigger cascading replenishment, pick/pack customer orders, and hand them over to ZADNA delivery agents. This is the React part of a MERN stack: use MSW now and keep an API layer ready for Express.

SOURCE OF TRUTH
Read first: 04_Interface_04_Local_Warehouse_Documentation_et_Prompt.md and the attached PDF "Phase 2 Interface 04 Local Warehouse Dashboard Reference". The PDF wins on conflict. Create a new app in /warehouse (or apps/warehouse). Reuse design tokens and Tailwind config from /client (or packages/ui). Do not modify other apps.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind CSS, React Router v6, Zustand, TanStack Query, TanStack Table v8, @dnd-kit (Kanban drag & drop, adjacent columns only), React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (stroke 1.75), Recharts, qrcode.react, @react-pdf/renderer (printable labels), papaparse (CSV), date-fns, MSW.

DESIGN SYSTEM (STRICT, same as Interfaces 01–03, never add colors or fonts)
Deep Olive #354F32 (sidebar, table headers, primary CTAs) | Fresh Green #6B8E45 (AVAILABLE, READY, RECEIVED, done steps) | Warm Cream #F7F4E9 (page canvas) | White #FFFFFF (cards, 1px border rgba(53,79,50,0.10), radius 12–16px) | Alert Terracotta #C85A32 (OUT_OF_STOCK, URGENT, destructive) | Amber #D9A21B (LOW_STOCK, PREPARING, warnings) | Blue-Slate #4A6A82 (IN_TRANSIT, RESERVED, OUT_FOR_DELIVERY) | Heritage Earth Brown #A4774E (optional origin tags) | Charcoal #252A24 (text and tabular figures).
Fonts: Sora 700/600 (headings, KPI numbers, wordmark), Inter 400/500 (body, tables, forms), IBM Plex Sans Arabic (AR/RTL).
Scale: H1 28/36, H2 22/30, H3 17/24, Body 14/20, Table 13/18, Caption 12/16. 8pt grid. Layout: 248px sidebar (collapsible 72px), 64px top context header, 12-col fluid grid, 20px gutters, 24px page padding. Table row 48px, header 40px, action buttons ≥ 40px. Lucide icons 1.75px (18–20px). WCAG AA. Status NEVER conveyed by color alone.

DYNAMIC & ATTRACTIVE UI (inside the design system)
1. SHADOWS: rest 0 2px 8px rgba(37,42,36,0.06) + border; interactive hover 0 10px 24px rgba(37,42,36,0.12) + translateY(-2px); overlays 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08).
2. BUTTONS: Primary (Olive), Secondary (outline), Ghost, Destructive (Terracotta), Icon-only × default, hover, pressed (scale 0.98), focus (2px Olive ring), disabled, loading, success. All frequent actions ≥ 40px.
3. MICRO-INTERACTIONS (150–200ms ease-out): KPI count-up; stock bar fill animation; order card elapsed-time shift (Amber >30 min, Terracotta >60 min); Kanban lift/drop settle; checklist tick + progress bar fill; toast stack; skeleton shimmer. prefers-reduced-motion fallback.
4. HERITAGE BACKGROUND: subtle monochrome line-art at 4–6% opacity (zellij, olive/dates branch) ONLY in sidebar footer, page header strips and empty states. Never behind tables, checklists or forms.
5. Keyboard: "/" focuses search, Space toggles focused checklist item, Enter confirms, Esc closes overlays, focus trap in modals.

THE 13 CORE COMPONENTS (build first, showcase at /dev/components)
1 StatusPill (Stock: AVAILABLE, LOW_STOCK, OUT_OF_STOCK · Transfers: REQUESTED, APPROVED, IN_TRANSIT, RECEIVED · Orders: CONFIRMED, PREPARING, READY, OUT_FOR_DELIVERY · RESERVED · Priority: URGENT, NORMAL) · 2 KpiCard · 3 StockBar (segmented Available/Reserved/Incoming vs Min Threshold) · 4 DataTable · 5 QuantityComparisonCell (Dispatched vs Received + variance ±2%) · 6 OrderCard (#ZDN-XXXX, item count, elapsed chip, priority, window, CTA) · 7 CascadeStepList (3 vertical steps with state & qty) · 8 ChecklistItem (checkbox, thumbnail, FR/AR, expected qty, actual weight/unit input) · 9 FormControls (UNIT/kg toggle, radio card) · 10 LivreurCard (avatar, vehicle, online dot, active routes, selectable) · 11 Buttons · 12 Modal, RightDrawer (520px), Toast, ConfirmDialog, NotificationCard, EmptyState, Skeleton · 13 LiveSyncPill (Synced / Syncing / Offline).

DOMAIN MODEL & BUSINESS LOGIC (lib/domain.ts)
- Stock: Available / Reserved / Incoming / Min Threshold. OUT_OF_STOCK if Avail=0, LOW_STOCK if Avail≤Min, else AVAILABLE.
- Shared ledger movements: TRANSFER_IN · RESERVE · RELEASE · SALE_OUT · ADJUSTMENT.
- Storefront link: on Verify & Receive (TRANSFER_IN), Available updates immediately and show visible confirmation: "Visible sur la boutique pour Annaba - 23" with mini green AVAILABLE pill.
- Order flow: CONFIRMED (stock already reserved) → PREPARING → READY → OUT_FOR_DELIVERY (handover to Livreur).
- 3-step Replenishment Cascade: 1. Assigned RDC (RDC Est) → 2. Neighbor RDCs (Nord, Sud) if partial → 3. Supplier request if no RDC covers.

THE 10 SCREENS (1440px, FR LTR + AR RTL)
01 TOP CONTEXT HEADER & LEFT SIDEBAR: 248px Olive sidebar (collapsible 72px) with 8 links (Dashboard, Incoming RDC Transfers + count, Local Inventory, Low-Stock Alerts + count, Customer Orders Queue + count + urgent dot, Prep & Packaging, Dispatch & Assign Livreur, Transfer History), FR|AR toggle, profile "Responsable entrepôt", AR slogan «بلادنا غنية بخيراتها، وزادنا يجمعها ليك». 64px header: fixed pill "Local Warehouse — Annaba 23" (tooltip "Rattaché à RDC Est — الشرق"), search (/), live sync pill, bell, date/time.
02 LOCAL WH OVERVIEW DASHBOARD: page header, shift summary, Amber/Terracotta alert strip. 4 KPI cards (Pending Orders to Prep, Ready for Pickup, Incoming RDC Trucks + ETA, Low-Stock SKUs). Widgets: "File de préparation" (top 5 urgent), "Camions attendus" (next 3), "Stock critique" (top 5 with stock bars), "Commandes du jour" funnel.
03 INCOMING RDC TRANSFERS & ONE-CLICK RECEPTION: list of IN_TRANSIT trucks (TRF-3102, origin, lines, total qty, ETA countdown/late, plate, driver click-to-call, "Verify & Receive (TRANSFER_IN)"). 520px+ right drawer: Dispatched vs Received table (prefilled for 1-click), ±2% variance chip, "Tout confirmer conforme", discrepancy note (required outside tolerance), CTA "Verify & Receive (TRANSFER_IN)". Success state: "+300 kg · Maintenant disponible sur la boutique pour Annaba - 23".
04 LOCAL INVENTORY MONITORING TABLE: summary chips, sync pill, Export CSV, filters + "Low stock only" + density toggle. Columns: SKU, Product FR/AR + origin tag, Available, Reserved, Incoming, Min Threshold, Status pill, "Request Replenishment" CTA. Row expansion: stock bar, lots/expiry, last 5 movements. Live cell flash on update.
05 SMART REPLENISHMENT REQUEST MODAL: auto-banner "Stock sous le seuil", qty + unit toggle + suggestion ("400 kg pour couvrir 7 jours"). 3-step vertical Stock Cascade check (1. RDC Est → 2. Nord/Sud → 3. Fournisseur), "Recommandé" tag, "Répartir" split option, urgency selector, dynamic CTA ("Envoyer la demande à RDC Est").
06 LOW-STOCK & OUT-OF-STOCK ALERTS: summary (Critical / Warning / Resolved). Terracotta cards (OUT_OF_STOCK, storefront hidden/shown badge, incoming qty) & Amber cards (LOW_STOCK, gauge vs threshold, days coverage). Actions: "Demander un réapprovisionnement" (opens screen 05), "Ignorer 24 h", "Marquer comme résolu". Compact banner variant for Dashboard/Inventory.
07 CUSTOMER ORDER PREPARATION QUEUE: Kanban / List toggle. Columns: CONFIRMED → PREPARING → READY with count & total items. Card: #ZDN-4821, item count, elapsed-time chip (Amber >30 min, Terracotta >60 min), delivery window, priority, customer/commune, CTA. Adjacent drag & drop only; moving to READY opens screen 08.
08 ORDER PICKING & PACKAGING CHECKLIST: full-screen modal. Stepper (Pick → Pack → Ready), per-item row (thumbnail, FR/AR, expected qty/weight, checkbox, actual weight ±5% or unit counter, Substitué/Indisponible). Progress bar ("5 / 8 vérifiés"), sealed/labeled toggle, printable label preview (ZADNA logo, QR code, COD amount). Sticky footer "Mark READY" (enabled only when all checked + toggle on).
09 ASSIGN DELIVERY AGENT (LIVREUR) MODAL: single/batch order header. Selectable online livreur cards (avatar, vehicle, online dot, active routes, rating; offline greyed), "Suggéré" tag, filters. Handover summary (packages, total COD), checkbox "Colis remis au livreur", CTA "Confirmer la remise" → OUT_FOR_DELIVERY.
10 REQUIRED UI STATES: dedicated frames for Empty Inventory (empty crate illustration), Low-Stock Warning Banner (Amber), Incoming Transfer Notification Card (Blue-Slate, TRF-3102), loading skeletons, inline error, offline sync (Terracotta), no-results, toasts.

BILINGUAL / RTL
Toggle sets <html lang dir>. In AR: sidebar right, drawers left, steppers & Kanban right-to-left, chevrons mirrored. IBM Plex Sans Arabic, Western digits, Latin IDs/SKUs/plates/#ZDN-XXXX forced LTR via <Ltr>. Dual labels: "Annaba 23 — عنابة", "RDC Est — الشرق".

MOCK DATA (real Algerian content, in MSW)
Warehouse: Entrepôt Annaba 23 (assigned RDC Est), manager Yacine Merabet. Incoming: TRF-3102 (RDC Est: Tomates 300 kg, Dattes 200 kg, Lben 300 u., ETA 14:30, plate 12345 118 25, driver Nabil T.), TRF-3108 (Huile d'olive 120 u., ETA 17:00). Inventory: Tomates (Avail 48 kg, Res 30, Inc 300, Min 100, LOW_STOCK), Dattes (Avail 210 kg, Res 40, Inc 200, Min 80), Miel de jujubier (Avail 0, Min 20, OUT_OF_STOCK), Lben (Avail 140 u., Min 60). Cascade (Tomates 400 kg): RDC Est 250 kg (partial) → RDC Nord 600 kg (split recommended). Orders: #ZDN-4821 (6 items, 18 min, Normal), #ZDN-4825 (3 items, 52 min, Urgent), #ZDN-4830 (9 items, 5 min, Normal). Livreurs: Karim B. (scooter, 1 route, online), Samia L. (van, 3 routes, online), Rachid M. (offline).

WORKFLOW (Planning mode; build, check console, open at 1440px FR then AR, screenshots, fix)
P1 Vite + tokens + fonts + i18n/RTL + MSW → P2 13 components + /dev/components → P3 Sidebar/Header + Overview → P4 Incoming Transfers + Reception drawer → P5 Inventory table + Replenishment modal + Alerts → P6 Orders Kanban/List → P7 Picking & Packaging checklist + QR label → P8 Assign Livreur → P9 UI states, a11y, polish. End with a walkthrough artifact.

ACCEPTANCE CRITERIA
- npm run dev runs with zero console errors; npm run build passes with zero TypeScript errors.
- End-to-end flow: Incoming Transfers → Verify & Receive (TRANSFER_IN) → Inventory (updated Available + storefront pill) → Replenishment Modal (cascade) → Orders Queue (CONFIRMED) → Picking Checklist → Mark READY → Assign Livreur → OUT_FOR_DELIVERY.
- Kanban allows adjacent moves only; Mark READY disabled until all items verified + sealed toggle on.
- Only token colors used; AR mode fully mirrored; axe zero serious/critical; no horizontal scroll at 1280/1440/1920.
```

## Conseils d'utilisation

- Lancer dans le même workspace que `/client`, `/supplier` et `/rdc`, sans modifier ces dossiers.
- Valider chaque phase avec des captures en `1440px`, FR puis AR.
- Une fois le backend Express prêt : « Replace MSW handlers with real calls using `VITE_API_URL` ».