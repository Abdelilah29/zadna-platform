# PROMPT 05 — ZADNA Frontend · Portail Fournisseur B2B (Desktop 1440px)

> Coller tel quel dans Antigravity (Agent Manager / Planning mode).
> Joindre aussi : `04_ZADNA_Supplier_Portal_Documentation.md` et le PDF « Interface 02 Supplier Portal Reference ».
> À créer dans le même dépôt que le storefront, dossier `/supplier`.

```
ROLE
You are a senior React + TypeScript engineer and product designer specialized in dense B2B dashboards. Build the complete frontend of the "ZADNA | زادنا" SUPPLIER PORTAL (Desktop 1440px) used by Algerian farmers, producers and cooperatives to submit products, propose prices in DZD and manage deliveries to the 4 Regional Distribution Centers (RDC): Nord, Est, Ouest, Sud. This is the React part of a MERN stack: use a mock API (MSW) now and keep an API layer ready for the Express backend.

SOURCE OF TRUTH
Read first: 04_ZADNA_Supplier_Portal_Documentation.md and the attached PDF "Phase 2 Interface 02 Supplier Portal Reference". The PDF wins on conflict. Create a new app in /supplier of the existing monorepo (sibling of /client). Reuse the design tokens and Tailwind config from /client (copy or share through packages/ui). Do not modify /client.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind CSS, React Router v6, Zustand, TanStack Query, TanStack Table v8, React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (stroke 1.75), Recharts (sparklines), react-dropzone, @react-pdf/renderer (receipts), JSZip + file-saver (ZIP), papaparse (CSV), qrcode.react, Leaflet + react-leaflet (OpenStreetMap), date-fns, MSW. Folder structure exactly as in section 2 of the documentation.

DESIGN SYSTEM (STRICT, same as Customer Storefront, never add colors or fonts)
Deep Olive #354F32 (sidebar with cream/white text, primary CTAs, table headers) | Fresh Green #6B8E45 (APPROVED / RECEIVED, KPI growth, stepper progress) | Warm Cream #F7F4E9 (page canvas) | White #FFFFFF (cards, 1px border rgba(53,79,50,0.10), radius 12–16px) | Earth Brown #A4774E (origin tags) | Terracotta #C85A32 (REJECTED, urgent alerts, destructive actions) | Charcoal #252A24 (text and tabular figures) | Amber #D9A21B (REQUESTED, pending validation, quantity variance flags).
Fonts: Sora 700/600 (titles, KPIs, logo), Inter 400/500 (body, tables, forms), IBM Plex Sans Arabic (AR/RTL).
Scale: H1 32/40, H2 24/32, H3 18/26, Body 15/22, Table 14/20, Caption 12/16. 8pt grid. Layout: fixed sidebar 264px (collapsible to 72px) + fluid 12-column area, 24px gutters, 32px page padding. Table rows 56px, header 44px. Tabular numbers right-aligned (font-variant-numeric: tabular-nums). Lucide icons 1.75px. WCAG AA. Status is NEVER conveyed by color alone: always icon + text.

DYNAMIC & ATTRACTIVE UI (must stay inside the design system)
1. SHADOWS on every card: rest 0 2px 8px rgba(37,42,36,0.06) + 1px border; interactive card hover 0 10px 24px rgba(37,42,36,0.12) + translateY(-2px) + border rgba(53,79,50,0.25); pressed 0 1px 3px rgba(37,42,36,0.10); drawers and modals 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08).
2. INTERACTIVE BUTTONS: Primary (Olive), Secondary (outline), Ghost, Destructive (Terracotta) with default, hover (lift 1px + darken + shadow), pressed (scale 0.98), focus (2px Olive ring, 2px offset), disabled, loading (spinner, label kept), success (check morph). Row actions in tables appear with a fade on row hover and are always reachable by keyboard.
3. MICRO-INTERACTIONS (200ms ease-out): KPI numbers count up on load; sparklines draw in; active stepper step pulses; status pill changes with a crossfade after a transition; drawer slides in (from the right in LTR, from the left in RTL); toasts stack and auto-dismiss; skeleton shimmer cream to white; table rows fade-in staggered (max 8). Full prefers-reduced-motion fallback (fades only).
4. HERITAGE BACKGROUND (subtle, B2B-appropriate): component <HeritageBackground/> with BLACK monochrome line-art at 4–6% opacity on the cream canvas: zellij star tessellation (main pattern), fennec fox, dates branch, olive branch, couscous bowl, tajine, Amazigh symbols, [placeholder: gandoura / Casbah / Tassili]. Create the SVGs yourself in /public/heritage. Use ONLY in the sidebar footer, page header strips, empty states, the registration rail and the receipt header. NEVER behind tables, forms, prices or buttons. Mirrored in RTL.
5. Keyboard: Ctrl/Cmd+K command palette (jump to a request, submit product, change language), "/" focuses search, Esc closes drawers and modals, focus trap in overlays.

THE 12 CORE COMPONENTS (build them first, showcase at /dev/components)
1 StatusPill (icon + text: REQUESTED clock Amber, APPROVED check Green, IN_TRANSIT truck, RECEIVED package-check Green, REJECTED x Terracotta) · 2 VerificationBadge (Unverified, Pending, Verified, Rejected) · 3 RdcTag (Nord/Est/Ouest/Sud + map-pin) · 4 OriginTag (Earth Brown, "Biskra · 07") · 5 KpiCard (icon chip, label, Sora number, trend delta, sparkline) · 6 DataTable (sticky Olive header 44px, sortable columns, checkboxes, row actions, 56px rows, pagination 10/25/50, TanStack Table) · 7 FormControls (bilingual FR | AR input, UNIT / kg toggle, dropzone, segmented RDC selector, masked RIB input) · 8 HorizontalStepper (4 steps, active step pulsed) · 9 AlertBanner (Amber, Green, Terracotta) · 10 Buttons (4 variants x 5 states) · 11 RightDrawer (520px, sticky header and footer) · 12 Toast and EmptyState (olive and dates crate illustration).

BUSINESS LOGIC (implement in lib/workflow.ts as the single source of truth)
Status flow: REQUESTED → APPROVED → IN_TRANSIT → RECEIVED, plus terminal REJECTED from REQUESTED.
- REQUESTED: supplier can Edit or Cancel the request.
- APPROVED (moved by ZADNA): supplier can "Mark as Dispatched" (→ IN_TRANSIT).
- IN_TRANSIT: supplier can View tracking and Contact the RDC.
- RECEIVED (moved by ZADNA/RDC): supplier can Download the PDF receipt.
- REJECTED (with explicit reason): supplier can Fix and resubmit.
The supplier can only trigger APPROVED → IN_TRANSIT. Other transitions (approve, reject, receive) are simulated by a dev-only panel at /dev/simulate so the full flow can be demonstrated. "Mark as Dispatched" stays DISABLED until date, vehicle plate and driver are filled. Every destructive or irreversible action (cancel, resubmit, dispatch) opens a confirmation dialog.

THE 8 SCREENS (1440px, FR LTR + AR RTL)
01 LEFT SIDEBAR + THIN TOP BAR: Olive sidebar 264px, collapsible to 72px (icons + tooltips), ZADNA logo, supplier chip "Coopérative El Amel · Vérifié", Lucide links (Dashboard, Mes produits / Soumettre, Demandes with live badge, Livraisons & suivi, Historique, Profil société, Notifications), FR | AR toggle, profile menu, AR slogan «بلادنا غنية بخيراتها، وزادنا يجمعها ليك» at the bottom. Top bar: page title, breadcrumb, search, primary CTA "Soumettre un produit".
02 SUPPLIER VERIFICATION & REGISTRATION: multi-section form with left progress rail and sticky save bar. A: raison sociale, producer type, NIF/NIS, wilaya/commune. B: dropzones (Registre de commerce, Carte fellah, NIF, Bio/ISO optional). C: RIB 20 digits masked and validated. D: summary and submit. States: in progress; submitted (read-only "Pending review"). Verification states Unverified → Pending → Verified | Rejected. Autosave draft.
03 OVERVIEW DASHBOARD: greeting "Bonjour, Coopérative El Amel" + Verified badge; Amber banner "2 demandes en attente · réponse sous 48 h"; 4 KPI cards (Pending, Approved, In Transit, Completed) with sparklines; table of the 8 latest requests; right column "Prochaines livraisons" and CTA "Soumettre un produit"; supplier reliability score card.
04 PRODUCT SUBMISSION & PRICE PROPOSAL: two columns, form left + LIVE PREVIEW right (updates as the user types). Fields: bilingual name FR | AR, category, origin wilaya (58 wilayas searchable), quantity + UNIT / kg toggle, unit price in DZD with auto total and market price range indicator (below / within / above), photo dropzone (up to 5, min 800px, validation), RDC segmented cards (Nord/Est/Ouest/Sud), delivery date, shelf life. Zod validation, inline errors, autosave draft, submit creates REQUESTED.
05 SUPPLY REQUESTS TABLE: toolbar (search by ID/product, filters Statut/RDC/Date/Catégorie, saved views, CSV export); status tabs with counters; columns REQ-ID, product FR/AR, RDC tag, qty, price DZD, date, status pill, contextual row actions by status; bulk action bar when rows are selected; pagination and page-size selector 10/25/50. Row click opens screen 06.
06 DETAIL DRAWER & DELIVERY TRACKING: 520px right drawer (left in RTL) with sticky header/footer. 4-step stepper (or Terracotta banner with the reason if REJECTED), summary card, delivery planning card (date, plate "12345 118 23", driver, RDC address + Leaflet mini-map), sticky CTA "Mark as Dispatched" (disabled until complete), activity feed timeline. Shows the correct actions for each status.
07 SUPPLY HISTORY ARCHIVE: filters (date, RDC, product), totals strip "126 livraisons · 842 300 DA reçus", table of RECEIVED requests with sent vs received variance (Amber flag when different), PDF receipt button per row, multi-select ZIP download, receipt preview modal with QR code and signatures.
08 UI STATES (also used app-wide): Pending Amber banner, Approved Green notice, Rejected Terracotta banner with price reason, Empty state (olive/dates crate + heritage motif), loading skeletons, inline errors, offline banner, validation summary, toasts.

BILINGUAL / RTL
Language toggle sets <html lang dir>. In AR: sidebar on the RIGHT, drawers from the LEFT, steppers right-to-left, chevrons mirrored (rtl:rotate-180), heritage composition mirrored. Use logical Tailwind utilities only (ms/me/ps/pe/start/end). Prices "12 500 DA" (FR) / "12 500 ج.د" (AR) with Western digits. Latin values (plates, IDs like REQ-2417, RIB, NIF) MUST be forced LTR with a <Ltr> component (dir="ltr", unicode-bidi: isolate). Tabular numbers stay right-aligned in FR and left-aligned logically (end) in AR.

MOCK DATA (real Algerian content, in MSW)
Supplier: Coopérative El Amel, Biskra (07), Verified. RDC: Nord (Alger, Rouiba), Est (Constantine, El Khroub), Ouest (Oran, Es Sénia), Sud (Ouargla). Requests: REQ-2417 Dattes Deglet Nour (500 kg, 1 250 DA/kg, Est, REQUESTED); REQ-2409 Huile d'olive (200 u., 1 800 DA, Nord, APPROVED); REQ-2398 Tomates fraîches (1 200 kg, 140 DA/kg, Ouest, IN_TRANSIT); REQ-2377 Miel de jujubier (150 u., 3 200 DA, Sud, RECEIVED); REQ-2361 Lben (300 u., 150 DA, Nord, REJECTED with price reason). Generate at least 30 requests across all statuses and 126 historical received deliveries totaling 842 300 DA, with some quantity variances. All 58 wilayas. No Lorem ipsum, no hot-linked images (use local SVG illustrations).

WORKFLOW (Planning mode; after each phase run the build, check the console, open the app at 1440px in FR then AR, take screenshots, fix issues)
Phase 1 foundations (Vite app, tokens, fonts, i18n, RTL, MSW, workflow.ts) → Phase 2 the 12 components + /dev/components → Phase 3 layout (Sidebar, TopBar, HeritageBackground, command palette) → Phase 4 Dashboard + Supply Requests table → Phase 5 Detail drawer with status transitions → Phase 6 Product submission with live preview → Phase 7 Registration & verification → Phase 8 History, PDF receipts, ZIP, QR → Phase 9 UI states, notifications, a11y, polish. Finish with a walkthrough artifact (screenshots of the 8 screens in FR and AR).

ACCEPTANCE CRITERIA
- npm run dev runs with zero console errors; npm run build passes with zero TypeScript errors.
- Full journey works end-to-end on mock data: Registration → Verification pending → Dashboard → Submit Product → Supply Requests (REQUESTED) → Drawer (APPROVED via /dev/simulate) → Mark as Dispatched (IN_TRANSIT) → RECEIVED → History receipt PDF download.
- Only transitions allowed by workflow.ts are possible; confirmation dialogs on destructive actions.
- Every button, tab, filter, row action, drawer and card has hover/pressed/focus states and a working handler.
- Only token colors are used. Amber only for REQUESTED, pending states and variance flags.
- AR mode: sidebar right, drawer left, Latin values forced LTR, no layout breakage.
- axe: zero serious/critical violations; Lighthouse accessibility ≥ 95; no horizontal scroll at 1280, 1440, 1920.
```

## Conseils d'utilisation

- Lancer dans le **même workspace** que le storefront, en demandant explicitement de ne pas toucher à `/client`.
- Valider chaque phase avec des captures en 1440px, FR puis AR.
- Pour corriger un détail : « Fix only the AR layout of the Request Detail Drawer, do not change other files ».
- Une fois le backend prêt : « Replace MSW handlers with real calls using VITE_API_URL, following section 9 of the documentation ».
