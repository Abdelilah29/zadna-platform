# Interface 04 — Local Warehouse Dashboard (Entrepôt de Wilaya) · Documentation + Prompt Antigravity

> Source : *Phase 2 — Interface 04 — Local Warehouse Dashboard Reference*. À lire avec `07_ZADNA_Architecture_Partagee_6_Interfaces.md`.

---

## 1. Rôle

Tableau de bord **mono-site** (1 wilaya, ex. **Annaba 23**, rattaché à **RDC Est**, responsable **Yacine Merabet**) pour : recevoir les transferts RDC, surveiller le stock local, déclencher le réapprovisionnement en cascade, préparer et emballer les commandes, remettre les colis aux livreurs.

**Lien boutique client :** dès un `TRANSFER_IN`, la quantité Available est mise à jour et la pilule du storefront passe à **✓ AVAILABLE — En stock local**, avec la confirmation « Visible sur la boutique pour Annaba - 23 ».

**Flux commande géré ici :** CONFIRMED (stock déjà réservé) → PREPARING → READY → remise livreur → OUT_FOR_DELIVERY.

## 2. Design

| Élément | Valeur |
|---|---|
| Sidebar | Olive 248px (72px réduit) |
| Header contextuel | 64px |
| Grille | 12 colonnes, gouttières 20px, padding 24px |
| Tableaux | lignes 48px, en-tête 40px |
| Boutons | ≥ 40px |
| Échelle | H1 28/36 · H2 22/30 · H3 17/24 · Body 14/20 · Table 13/18 · Caption 12/16 |
| Couleurs | Olive `#354F32` (sidebar, en-têtes, CTA) · Green `#6B8E45` (AVAILABLE, READY, RECEIVED) · Amber `#D9A21B` (LOW_STOCK, PREPARING) · Terracotta `#C85A32` (OUT_OF_STOCK, URGENT) · **Blue-Slate `#4A6A82`** (IN_TRANSIT, RESERVED, OUT_FOR_DELIVERY) · Earth Brown (origine, optionnel) |

## 3. Les 10 écrans

| # | Écran | Points clés |
|---|---|---|
| 01 | Context Header + Sidebar | 8 liens (Dashboard, Incoming RDC Transfers, Local Inventory, Low-Stock Alerts, Customer Orders Queue, Prep & Packaging, Dispatch & Assign Livreur, Transfer History), FR\|AR, profil, slogan AR. Header : badge fixe « Local Warehouse — Annaba 23 » (tooltip RDC Est), recherche (`/`), pill synchro live, cloche, date/heure |
| 02 | Overview | Bandeau alerte (3 SKU stock bas · 1 rupture), 4 KPI (Pending Orders to Prep, Ready for Pickup, Incoming RDC Trucks, Low-Stock SKUs), widgets : file de préparation (5 urgentes), camions attendus (3), stock critique (5 avec barres), funnel commandes du jour |
| 03 | Incoming Transfers & One-Click Reception | Liste IN_TRANSIT (TRF-3102 : origine, ETA, plaque, chauffeur, bouton Verify & Receive). Drawer ≥ 520px : Dispatched vs Received prérempli, variance ±2 %, « Tout confirmer conforme », note d'écart, CTA Verify & Receive → `TRANSFER_IN`. Succès : mise à jour boutique client |
| 04 | Local Inventory Table | Puces résumé, export CSV, filtres (Catégorie, Statut, Origine, Low stock only, densité). Colonnes SKU, produit FR/AR, Available, Reserved, Incoming, Min Threshold, Statut, Request Replenishment. Expansion : stock bar, lots/péremption, 5 derniers mouvements |
| 05 | Smart Replenishment Modal | Bandeau « sous le seuil », qté + suggestion (400 kg pour 7 jours), cascade 3 étapes (1 RDC Est → 2 RDC Nord/Sud → 3 Fournisseur), tag Recommandé, option Répartir, urgence Normal/Urgent, CTA dynamique « Envoyer la demande à RDC Est » |
| 06 | Low-Stock & Out-of-Stock Alerts | Compteurs Critical/Warning/Resolved ; cartes Terracotta (OUT_OF_STOCK, statut boutique, arrivage) et Amber (LOW_STOCK, jauge courant/seuil, jours de couverture) ; actions Demander réappro, Ignorer 24 h, Marquer résolu ; variante bandeau compact |
| 07 | Customer Order Queue | Kanban / Liste. Colonnes CONFIRMED → PREPARING → READY. Carte #ZDN-4821 : articles, temps écoulé (Amber > 30 min, Terracotta > 60 min), créneau, priorité, client/commune, CTA. Drag & drop adjacent uniquement ; vers READY ouvre l'écran 08 |
| 08 | Picking & Packaging Checklist | Modale plein écran. Stepper Pick → Pack → Ready, checklist par article (miniature FR/AR, poids réel ±5 % ou compteur unité, Substitué / Indisponible), progression (5/8), toggle colis scellé, aperçu étiquette imprimable (logo, QR, COD), CTA collant Mark READY |
| 09 | Assign Delivery Agent | Cartes livreurs (avatar, véhicule, point vert en ligne, tournées actives, note ; hors-ligne grisé), tag Suggéré, filtres, récap remise (colis, montant COD), case « Colis remis », CTA Confirmer la remise → OUT_FOR_DELIVERY |
| 10 | UI States | Empty inventory, bannière stock bas Amber, carte transfert entrant Blue-Slate (TRF-3102), squelettes, erreur inline, synchro hors-ligne Terracotta, zéro résultat, toasts |

## 4. Les 13 composants

StatusPill (stock, transferts, commandes, priorité) · KpiCard · StockBar (Available/Reserved/Incoming + marqueur Min Threshold) · DataTable · QuantityComparisonCell · OrderCard · CascadeStepList · ChecklistItem · FormControls (UNIT/kg, radio card) · LivreurCard · Buttons (5 états) · Modal/Drawer 520px/Toast · LiveSyncPill (Synced/Syncing/Offline).

## 5. Données

- Entrants : **TRF-3102** (RDC Est : Tomates 300 kg, Dattes 200 kg, Lben 300 u., ETA 14:30, plaque `12345 118 25`, chauffeur Nabil T.) · **TRF-3108** (Huile d'olive 120 u., ETA 17:00).
- Cascade (Tomates 400 kg) : RDC Est 250 kg (partiel) → RDC Nord 600 kg (couvre le reste, répartition recommandée).
- Commandes : #ZDN-4821 (6 art., 18 min, Normal) · #ZDN-4825 (3 art., 52 min, Urgent) · #ZDN-4830 (9 art., 5 min, Normal).
- Livreurs : Karim B. (scooter, 1 tournée) · Samia L. (van, 3 tournées) · Rachid M. (hors-ligne).

## 6. Nouvelles UI proposées (ajouts)

1. **Scan QR** du camion/colis pour réceptionner et pour cocher les articles à la préparation.
2. **Optimisation du picking** : tri des articles par zone/rayon, mode « vague » (plusieurs commandes).
3. **Comptage d'inventaire** (cycle count) qui génère un `ADJUSTMENT` avec justification.
4. **Lots FEFO + alerte péremption** avec suggestion « passer en Anti-Gaspi -40 % ».
5. **Notifications sonores et bureau** à l'arrivée d'une commande ou d'un camion.
6. **Chronomètre SLA** par commande et vue « commandes en retard ».
7. **Photo de preuve** sur écart de réception ou substitution.
8. **Rapport de clôture de journée** (PDF) : commandes préparées, remises, écarts.
9. **Aperçu live côté client** : miniature de la pilule storefront qui change après réception.
10. **Raccourcis** : `/` recherche, `Espace` coche, `Entrée` confirme, `?` aide.

---

## 7. PROMPT ANTIGRAVITY

```
ROLE
You are a senior React + TypeScript engineer and product designer specialized in operational dashboards. Build the frontend of the "ZADNA | زادنا" LOCAL WAREHOUSE DASHBOARD (single-wilaya warehouse, e.g. Annaba 23), Desktop 1440px, in apps/warehouse of the existing monorepo. It is the React part of a MERN stack: use the shared mock API (packages/mock-api) and shared packages (tokens, ui, domain, i18n). Do not modify other apps.

SOURCE OF TRUTH
The attached PDF "Phase 2 Interface 04 Local Warehouse Dashboard Reference" (wins on conflict), 07_ZADNA_Architecture_Partagee_6_Interfaces.md, and this file.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind (tokens preset), React Router v6, Zustand, TanStack Query + TanStack Table v8, @dnd-kit (Kanban drag & drop, adjacent columns only), React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (1.75px), Recharts, qrcode.react, @react-pdf/renderer, date-fns, MSW.

DESIGN SYSTEM (STRICT, never add colors or fonts)
Deep Olive #354F32 (sidebar with cream text, table headers, primary CTAs) | Fresh Green #6B8E45 (AVAILABLE, READY, RECEIVED, completed steps) | Warm Cream #F7F4E9 | White #FFFFFF (1px border rgba(53,79,50,0.10), radius 12–16px) | Terracotta #C85A32 (OUT_OF_STOCK, URGENT, destructive) | Amber #D9A21B (LOW_STOCK, PREPARING, warnings) | Blue-Slate #4A6A82 (IN_TRANSIT, RESERVED, OUT_FOR_DELIVERY) | Earth Brown #A4774E (optional origin tags) | Charcoal #252A24.
Fonts: Sora 700/600 (titles, KPIs, logo), Inter 400/500, IBM Plex Sans Arabic. Scale: H1 28/36, H2 22/30, H3 17/24, Body 14/20, Table 13/18, Caption 12/16. 8pt grid. Sidebar 248px (collapsible 72px), header 64px, 12-col fluid grid (20px gutters, 24px padding), table rows 48px, header 40px, action buttons ≥ 40px. Lucide 1.75px. WCAG AA. Status never by color alone.

DYNAMIC & ATTRACTIVE UI (inside the design system)
- Card shadows: rest 0 2px 8px rgba(37,42,36,0.06) + border; interactive hover 0 10px 24px rgba(37,42,36,0.12) + translateY(-2px); overlays 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08).
- All buttons with default, hover, pressed, focus (2px Olive ring), disabled, loading, success states.
- Micro-interactions 200ms ease-out: KPI count-up, stock bar fill animation, order card elapsed-time color shift (Amber >30 min, Terracotta >60 min), Kanban drag lift + drop settle, checklist tick animation with progress bar, success check on Verify & Receive, toast stack, skeleton shimmer cream→white. prefers-reduced-motion fallback.
- Very subtle HeritageBackground (black line-art 4–6%: zellij, dates/olive branches, tajine, couscous bowl, [placeholder: gandoura / Casbah / Tassili]) only in sidebar footer, page header strips and empty states. Never behind tables, forms, checklists or buttons.
- Keyboard: "/" focuses search, Space ticks the focused checklist item, Enter confirms, "?" shows shortcuts, Esc closes overlays, focus trap in modals.

THE 10 SCREENS (full detail in section 3): 01 Context Header + Left Sidebar · 02 Overview Dashboard · 03 Incoming RDC Transfers & One-Click Reception (drawer ≥ 520px) · 04 Local Inventory Monitoring Table (expandable rows) · 05 Smart Replenishment Request Modal (3-step cascade visual, Recommended tag, split option, urgency) · 06 Low-Stock & Out-of-Stock Alerts (Terracotta/Amber cards, snooze 24h, compact banner variant) · 07 Customer Order Preparation Queue (Kanban CONFIRMED → PREPARING → READY / List toggle) · 08 Order Picking & Packaging Checklist (full-screen modal, Pick → Pack → Ready, weight ±5%, Substituted/Unavailable, label preview with QR + COD, sticky Mark READY) · 09 Assign Delivery Agent Modal (online cards, Suggested tag, COD summary, handover checkbox, Confirm handover → OUT_FOR_DELIVERY) · 10 Required UI States.

13 CORE COMPONENTS (reuse from packages/ui when present)
StatusPill, KpiCard, StockBar, DataTable, QuantityComparisonCell, OrderCard, CascadeStepList, ChecklistItem, FormControls, LivreurCard, Buttons, Modal/Drawer(520px)/Toast, LiveSyncPill.

DOMAIN LOGIC (use packages/domain, the shared ledger and the mock store)
- Stock per SKU: Available / Reserved / Incoming / Min Threshold. Status: Available = 0 → OUT_OF_STOCK; below threshold → LOW_STOCK; else AVAILABLE.
- Verify & Receive writes TRANSFER_IN: Available += received quantity, Incoming -= dispatched quantity, transfer becomes RECEIVED. Variance above ±2% requires a note. After success show a confirmation "Visible sur la boutique pour Annaba - 23" and update the shared store so apps/storefront turns the availability pill to "✓ AVAILABLE — En stock local" (live via BroadcastChannel).
- Order flow handled here: CONFIRMED (stock already RESERVED) → PREPARING → READY → OUT_FOR_DELIVERY. Drag & drop only between adjacent columns; dropping into READY opens screen 08. Final handover (screen 09) sets OUT_FOR_DELIVERY and appears in apps/driver.
- Replenishment cascade: 1 assigned RDC (RDC Est) → 2 neighbor RDCs (Nord, Sud) when coverage is partial → 3 supplier request when no RDC covers. "Split" distributes the quantity across steps. CTA label updates dynamically ("Envoyer la demande à RDC Est").
- Weight items accept ±5% tolerance; unit items use a counter. Substituted/Unavailable updates the order and notifies the storefront.
- Destructive actions (ignore alert, mark unavailable, cancel handover) require confirmation.

NEW FEATURES TO BUILD
QR scan to receive and to tick items (BarcodeDetector with manual fallback), shelf-zone sorted picking and wave mode, cycle count generating ADJUSTMENT, FEFO lots + expiry alert suggesting Anti-Gaspi -40%, sound and desktop notifications for new orders/trucks (permission-aware), SLA timer and "late orders" view, photo proof for variance/substitution, end-of-day PDF report, live storefront-pill mini preview after reception, command shortcut help overlay.

BILINGUAL / RTL
Language toggle sets <html lang dir>. In AR: sidebar on the right, drawers from the left, steppers and Kanban columns right-to-left, chevrons mirrored. Logical Tailwind utilities only. SKU, #ZDN-XXXX, TRF-XXXX, plates forced LTR with <Ltr>. Prices "6 840 DA" / "6 840 ج.د", Western digits, tabular.

MOCK DATA (real Algerian content, shared mock-api)
Warehouse Annaba 23 attached to RDC Est, manager Yacine Merabet. Incoming: TRF-3102 (RDC Est: Tomates 300 kg, Dattes 200 kg, Lben 300 u., ETA 14:30, plate 12345 118 25, driver Nabil T.), TRF-3108 (Huile d'olive 120 u., ETA 17:00). Cascade example: Tomates 400 kg → RDC Est 250 kg partial → RDC Nord 600 kg covers the rest (split recommended). Orders: #ZDN-4821 (6 items, 18 min, Normal), #ZDN-4825 (3 items, 52 min, Urgent), #ZDN-4830 (9 items, 5 min, Normal) plus 12 more. Livreurs: Karim B. (scooter, 1 route, online), Samia L. (van, 3 routes, online), Rachid M. (offline). At least 40 SKUs with 3 LOW_STOCK and 1 OUT_OF_STOCK, lots with expiry dates, movement history. No Lorem ipsum.

WORKFLOW (Planning mode; after each phase build, check console, open at 1440px in FR then AR, screenshots, fix)
P1 shell + shared packages + RTL → P2 13 components + /dev/components → P3 Sidebar/Header/Overview → P4 Incoming transfers + reception drawer → P5 Inventory table + Replenishment modal + Alerts → P6 Orders Kanban/List → P7 Picking & Packaging checklist + label → P8 Assign Livreur → P9 UI states, notifications, a11y, polish. End with a walkthrough artifact (10 screens, FR and AR).

ACCEPTANCE CRITERIA
- Zero TypeScript and console errors; build passes.
- End-to-end demo: Incoming Transfers → Verify & Receive (TRANSFER_IN) → Inventory updated + storefront pill changes → Replenishment modal (cascade) → Orders (CONFIRMED) → Picking checklist → Mark READY → Assign Livreur → OUT_FOR_DELIVERY visible in apps/driver.
- Kanban allows adjacent moves only; Mark READY disabled until all items are verified.
- Only token colors; Amber/Blue-Slate/Terracotta used as defined.
- FR and AR complete; axe zero serious/critical; no horizontal scroll at 1280/1440/1920.
```
