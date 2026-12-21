# Interface 03 — Regional Warehouse Dashboard (RDC) · Documentation + Prompt Antigravity

> ⚠ **Le PDF « Interface 03 » reçu est une page blanche (aucun contenu).**
> Cette spécification est donc **dérivée** de ce que les Interfaces 02, 04 et 06 disent du RDC (réception fournisseur, cascade de réapprovisionnement, transferts vers entrepôts, rôle RDC Manager, 4 RDC).
> Elle est cohérente avec le reste du projet mais **à confirmer**. Si vous renvoyez le bon PDF, je l'aligne.

---

## 1. Rôle

Tableau de bord opérationnel (Desktop 1440px) d'un **Centre de Distribution Régional** (ex. **RDC Est**, Constantine / El Khroub) utilisé par le **RDC Manager** (accès limité à 1 RDC) pour :
1. recevoir les livraisons des fournisseurs (`SUPPLY_IN`) ;
2. traiter les demandes de réapprovisionnement des entrepôts de wilaya (étape 1 de la cascade) ;
3. expédier les transferts (`TRANSFER_OUT`) vers les entrepôts locaux ;
4. répondre aux demandes des RDC voisins (étape 2 de la cascade) ;
5. surveiller le stock régional et les alertes.

Contexte de démo : RDC Est dessert notamment Annaba 23, Skikda 21, Constantine 25, Biskra 07 (à confirmer avec l'Admin, écran « Hiérarchie »).

## 2. Design

Identique à l'Interface 04 : sidebar Olive **248px** (72px réduit), header **64px**, grille 12 colonnes (gouttières 20px, padding 24px), lignes 48px, en-tête de tableau 40px, boutons ≥ 40px. Échelle : H1 28/36, H2 22/30, H3 17/24, Body 14/20, Table 13/18, Caption 12/16. Couleurs : voir `07_` (Blue-Slate `#4A6A82` pour IN_TRANSIT/RESERVED).

## 3. Les 10 écrans proposés

| # | Écran | Contenu |
|---|---|---|
| 01 | Sidebar + Header contextuel | Sidebar 8 liens (Dashboard, Supplier Deliveries, RDC Inventory, Replenishment Requests, Outgoing Transfers, Dispatch & Fleet, Transfer History, Alerts) + FR\|AR + slogan AR. Header : badge fixe **RDC Est**, recherche (`/`), pill synchro live, cloche, date/heure |
| 02 | Overview Dashboard | Bandeau alerte, 4 KPI (Livraisons fournisseurs attendues, Demandes d'entrepôts à traiter, Camions en route, SKU sous seuil), widgets : demandes urgentes, camions du jour, stock critique (barres), carte des wilayas desservies (santé) |
| 03 | Supplier Deliveries & Reception | Liste des livraisons `IN_TRANSIT` (REQ-2417, fournisseur, ETA, plaque, chauffeur). Drawer 520px : tableau Expédié vs Reçu, variance ±2 %, « Tout confirmer conforme », note d'écart, photo, CTA **Verify & Receive** → `SUPPLY_IN` + statut RECEIVED |
| 04 | RDC Inventory | Table SKU : Available / Reserved / Incoming / Min Threshold, statut, expansion (stock bar, lots/péremption, 5 derniers mouvements), export CSV, filtres |
| 05 | Replenishment Requests Inbox | Demandes des entrepôts (étape 1) et des RDC voisins (étape 2) : priorité Normal/Urgent, qté demandée vs disponible, actions **Accepter**, **Accepter partiel**, **Rediriger vers RDC voisin**, **Refuser** avec motif |
| 06 | Create Outgoing Transfer | Modale/drawer : entrepôt destinataire, lignes produits, qté, camion/chauffeur/plaque (`12345 118 25`), ETA, **Expédier** → `TRANSFER_OUT`, statut IN_TRANSIT |
| 07 | Outgoing Transfers (Kanban/Liste) | Colonnes REQUESTED → APPROVED → IN_TRANSIT → RECEIVED, cartes `TRF-3102`, destination, ETA, suivi |
| 08 | Dispatch & Fleet | Camions et chauffeurs (disponible, en route, maintenance), planning du jour, charge par camion |
| 09 | Alerts & Stock Health | Cartes Terracotta (rupture) et Amber (seuil), jours de couverture, actions : demander au fournisseur, rediriger, ignorer 24h, résolu |
| 10 | UI States | Empty inventory, bannière stock bas, carte transfert entrant (Blue-Slate), squelettes, erreur, offline (Terracotta), zéro résultat, toasts |

## 4. Données de démo

- RDC Est (Constantine, El Khroub), responsable : à inventer (ex. **Amine Boudjemaa**).
- Livraisons fournisseur : REQ-2417 Dattes Deglet Nour 500 kg (Coopérative El Amel, Biskra) ; autres demandes de la liste du PDF 02.
- Transferts : **TRF-3102** (RDC Est → Annaba 23 : Tomates 300 kg, Dattes 200 kg, Lben 300 u., ETA 14:30, plaque `12345 118 25`, chauffeur Nabil T.) ; **TRF-3108** (Huile d'olive 120 u., ETA 17:00).
- Cascade : Tomates 400 kg demandés par Annaba → RDC Est dispose de 250 kg (partiel) → reste redirigé vers RDC Nord (600 kg).

## 5. Nouvelles UI proposées (ajouts)

1. **Scan QR/code-barres** à la réception (caméra si disponible, saisie manuelle sinon).
2. **FEFO** : mise en évidence des lots qui expirent en premier + suggestion Anti-Gaspi.
3. **Chargement camion** : jauge de charge (kg/m³) en direct.
4. **Capacité de couverture** : « stock suffisant pour N jours » par wilaya desservie.
5. **Photo de preuve** sur écart de réception.
6. **Bon de transfert PDF** imprimable (QR + signatures).
7. **Densité tableau** (confortable/compact) et vues enregistrées.
8. **Palette Ctrl+K** et aide `?`.
9. **File de demandes triée par urgence + SLA** (chrono en Amber puis Terracotta).

---

## 6. PROMPT ANTIGRAVITY

```
ROLE
You are a senior React + TypeScript engineer and product designer specialized in dense operational dashboards. Build the frontend of the "ZADNA | زادنا" REGIONAL WAREHOUSE (RDC) DASHBOARD, Desktop 1440px, in apps/rdc of the existing monorepo. This is the React part of a MERN stack: use the shared mock API (packages/mock-api) and the shared packages (tokens, ui, domain, i18n). Do not modify other apps.

IMPORTANT
The official reference PDF for this interface was blank. This brief is DERIVED from the other ZADNA interface specs (02 Supplier, 04 Local Warehouse, 06 Admin). Implement it as written, keep the code easy to adapt, and list every assumption in docs/rdc-assumptions.md.

SOURCE OF TRUTH
07_ZADNA_Architecture_Partagee_6_Interfaces.md (tokens, domain, ledger, statuses, shared mock flow) and this file's sections 1–5.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind (tokens preset), React Router v6, Zustand, TanStack Query + TanStack Table v8, React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (1.75px), Recharts, react-dropzone, @react-pdf/renderer (transfer slip), qrcode.react, Leaflet + react-leaflet, date-fns, MSW.

DESIGN SYSTEM (STRICT, never add colors or fonts)
Deep Olive #354F32 | Fresh Green #6B8E45 | Warm Cream #F7F4E9 | White #FFFFFF (1px border rgba(53,79,50,0.10), radius 12–16px) | Earth Brown #A4774E | Terracotta #C85A32 (OUT_OF_STOCK, URGENT, REJECTED, destructive) | Amber #D9A21B (LOW_STOCK, PREPARING, warnings) | Blue-Slate #4A6A82 (IN_TRANSIT, RESERVED, OUT_FOR_DELIVERY) | Charcoal #252A24.
Fonts: Sora 700/600, Inter 400/500, IBM Plex Sans Arabic. Scale: H1 28/36, H2 22/30, H3 17/24, Body 14/20, Table 13/18, Caption 12/16. 8pt grid. Sidebar 248px (collapsible 72px), header 64px, 12-col fluid grid (20px gutters, 24px padding), table rows 48px, header 40px, buttons ≥ 40px. WCAG AA. Status never by color alone (icon + text).

DYNAMIC & ATTRACTIVE UI (inside the design system)
- Card shadows: rest 0 2px 8px rgba(37,42,36,0.06) + border; interactive hover 0 10px 24px rgba(37,42,36,0.12) + translateY(-2px); overlays 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08).
- Buttons with default, hover, pressed (scale 0.98), focus (2px Olive ring), disabled, loading, success.
- Micro-interactions (200ms ease-out): KPI count-up, stock bars animate, status pill crossfade, drawer slide (right in LTR, left in RTL), toast stack, skeleton shimmer cream→white. prefers-reduced-motion fallback.
- Very subtle HeritageBackground (black line-art at 4–6%: zellij, dates branch, olive branch, tajine, [placeholder: gandoura / Casbah / Tassili]) ONLY in sidebar footer, page header strips and empty states. Never behind tables, forms or buttons.
- Keyboard: "/" search, Ctrl/Cmd+K palette, "?" shortcuts, Esc closes overlays, focus trap.

SCREENS (see section 3 for details): 01 Sidebar + Context Header (fixed badge "RDC Est", live sync pill) · 02 Overview Dashboard · 03 Supplier Deliveries & Reception (drawer: Dispatched vs Received, ±2% variance, Verify & Receive → SUPPLY_IN, status RECEIVED) · 04 RDC Inventory (Available/Reserved/Incoming/Min Threshold, expandable rows) · 05 Replenishment Requests Inbox (accept, partial accept, redirect to neighbor RDC, refuse with reason) · 06 Create Outgoing Transfer (→ TRANSFER_OUT, IN_TRANSIT) · 07 Outgoing Transfers Kanban/List (REQUESTED → APPROVED → IN_TRANSIT → RECEIVED) · 08 Dispatch & Fleet · 09 Alerts & Stock Health · 10 UI States.

CORE COMPONENTS (reuse from packages/ui when they exist; create there when shared, in apps/rdc otherwise)
StatusPill, KpiCard, StockBar (segmented Available/Reserved/Incoming + Min Threshold marker), DataTable, QuantityComparisonCell (Dispatched vs Received + variance), CascadeStepList (3 vertical steps), TransferCard, TruckCard, ChecklistItem, FormControls (UNIT/kg toggle), RightDrawer 520px, Modal, Toast, LiveSyncPill (Synced / Syncing / Offline), EmptyState, Skeleton, Ltr.

BUSINESS LOGIC
- Role: RDC Manager scoped to ONE RDC. Hide any data of other RDCs except the neighbor-request inbox.
- Supplier reception: REQ IN_TRANSIT → RECEIVED; writes SUPPLY_IN to the shared ledger; variance beyond ±2% requires a note.
- Outgoing transfer: creating and dispatching writes TRANSFER_OUT (stock Available decreases, destination Incoming increases) and sets IN_TRANSIT; destination receipt (done in apps/warehouse) sets RECEIVED and TRANSFER_IN.
- Replenishment cascade: step 1 assigned RDC (this RDC), step 2 neighbor RDCs, step 3 supplier request. Partial accept must propose redirecting the remainder.
- Refuse and cancel actions open a confirmation dialog.

NEW FEATURES TO BUILD
QR/barcode scan at reception (BarcodeDetector API with manual fallback), FEFO lot highlighting, truck load gauge, coverage-days indicator, photo proof on variance, printable transfer slip PDF with QR, density toggle and saved views, command palette, SLA timers on request cards.

RTL
Language toggle sets <html lang dir>. In AR: sidebar right, drawers left, Kanban and steppers right-to-left, chevrons mirrored. Logical Tailwind utilities only. Prices "12 450 ج.د" style, Western digits. SKU, TRF-XXXX, REQ-XXXX, plates and IDs forced LTR with <Ltr>.

MOCK DATA (in packages/mock-api, shared)
RDC Est (Constantine, El Khroub). TRF-3102 (Tomates 300 kg, Dattes 200 kg, Lben 300 u., ETA 14:30, plate 12345 118 25, driver Nabil T.) and TRF-3108 (Huile d'olive 120 u., ETA 17:00). REQ-2417 Dattes Deglet Nour 500 kg from Coopérative El Amel (Biskra 07). Cascade: Annaba asks 400 kg tomatoes → RDC Est has 250 kg → remainder redirected to RDC Nord (600 kg). At least 40 SKUs, 20 transfers in all statuses, 15 replenishment requests (5 urgent), 8 trucks, wilayas served by RDC Est. No Lorem ipsum.

WORKFLOW (Planning mode; after each phase build, check console, open at 1440px in FR then AR, take screenshots, fix)
P1 app shell + providers + shared packages wiring → P2 components → P3 Sidebar/Header/Overview → P4 Supplier reception → P5 Inventory → P6 Replenishment inbox + Create transfer → P7 Transfers Kanban + Dispatch & Fleet → P8 Alerts + UI states + a11y + polish. Finish with a walkthrough artifact.

ACCEPTANCE CRITERIA
- Zero TypeScript and console errors; build passes.
- Demo flow works with the shared mock store: receive REQ-2417 (SUPPLY_IN) → process Annaba request → dispatch TRF-3102 (TRANSFER_OUT) → visible as incoming in apps/warehouse.
- Only token colors; Amber and Blue-Slate used as defined.
- FR and AR complete, no layout breakage; axe zero serious/critical; no horizontal scroll at 1280/1440/1920.
```
