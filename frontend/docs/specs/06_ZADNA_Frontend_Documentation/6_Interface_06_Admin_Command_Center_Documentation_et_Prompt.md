# Interface 06 — Global Administrator Command Center (Desktop 1440px) · Documentation + Prompt Antigravity

> Source : *Phase 2 — Interface 06 — Global Administrator Command Center Reference*. À lire avec `07_ZADNA_Architecture_Partagee_6_Interfaces.md`.

---

## 1. Rôle

Console d'administration exécutive pour superviser en temps réel **tout le réseau ZADNA** : 58 wilayas, 4 RDC, entrepôts locaux, stocks, transferts, commandes, livraisons, fournisseurs et utilisateurs (RBAC). Utilisateur de démo : **Nadia Cherif**, Administrateur.

## 2. Design

| Élément | Valeur |
|---|---|
| Sidebar | Olive 256px (72px réduit), 11 liens métier + 2 secondaires (Audit Log, Escalations) |
| Top bar | 64px |
| Grille | 12 colonnes, gouttières 20px, padding 24px |
| Tableaux | lignes 48px (compact 40px) |
| Échelle | H1 28/36 · H2 22/30 · H3 17/24 · Body 14/20 · Table 13/18 |
| Montants | `12 450 000 DA` / `12 450 000 ج.د` |
| Graphiques | Base **Olive, Green, Earth Brown, Cream**. **Terracotta et Amber réservés aux alertes** |
| Statuts | Terracotta (ruptures critiques, REJECTED, ADMIN_OVERRIDE) · Amber (LOW_STOCK, REQUESTED, attente) · Blue-Slate `#4A6A82` (IN_TRANSIT, RESERVED, OUT_FOR_DELIVERY) · Green (sain, AVAILABLE, deltas positifs) |

## 3. Domaine, RBAC, Override

- **Hiérarchie :** 58 wilayas → 1 entrepôt local (`parent_rdc_id`) → 4 RDC → fournisseurs.
- **Mouvements :** `SUPPLY_IN`, `TRANSFER_OUT`, `TRANSFER_IN`, `RESERVE`, `RELEASE`, `SALE_OUT`, `ADJUSTMENT`, `ADMIN_OVERRIDE`.
- **RBAC (6 rôles) :** Client · Supplier · RDC Manager · Local WH Manager · Livreur · Admin.
- **Emergency Override** (Admin seul) : contourne la file d'approbation (transfert créé `APPROVED`), exige un **motif** et la saisie du mot **OVERRIDE**, journalisé (`ADMIN_OVERRIDE`) dans l'Audit Log.

## 4. Les 14 écrans

| # | Écran | Points clés |
|---|---|---|
| 01 | Sidebar + Top bar | 256px Olive, FR\|AR, slogan AR ; top bar : fil d'Ariane, palette `Ctrl+K`, live sync, Actions rapides |
| 02 | Global Overview | 4 KPI (Active Orders 1 842, Total Stock Value 148 600 000 DA, Pending Transfers 37 dont 6 urgents, Active Deliveries 214 / 186 livreurs en ligne), diagramme réseau (4 RDC + wilayas colorées par santé), flux live (Smart Replenishment / Shortage), top 5 wilayas à risque |
| 03 | Users & RBAC | 6 cartes rôle, tableau utilisateurs (scope, statut, impersonate, suspend), modale d'assignation + aperçu permissions (saisie `ADMIN` pour promouvoir Admin) |
| 04 | Supplier Approval Queue | Onglets En attente/Approuvés/Rejetés/Suspendus ; split 40 % file / 60 % revue ; visionneuse documents (RC/carte fellah, NIF, RIB masqué + Révéler journalisé), détection de doublons, Approuver / Corrections / Rejeter |
| 05 | Master Bilingual Catalog | Arbre catégories + table FR/AR (saisonnalité 12 mois, alerte traduction manquante) ; drawer 520px + règles Anti-Gaspi -40 % avec aperçu prix barré live |
| 06 | 58-Wilaya & Warehouse Hierarchy | Vues Table · Map · Tree ; affectation `parent_rdc_id` avec aperçu d'impact (ex. Biskra Est↔Sud) ; contrôle « Cohérence du réseau » (58/58, zéro orphelin) |
| 07 | Global Inventory Matrix | Filtres multi-niveaux (RDC/Local, région, wilaya, Low stock only), regroupement produit/entrepôt, barre réseau d'un SKU, Emergency transfer / Adjust stock |
| 08 | Transfers & Emergency Override | Kanban REQUESTED → APPROVED → IN_TRANSIT → RECEIVED / Table + drawer 520px ; modale Override (en-tête rouge, impact avant/après, motif, saisie OVERRIDE) |
| 09 | Order & Delivery Supervision | Onglets Commandes · Livraisons · Livreurs ; SLA Green/Amber/Terracotta ; annulation avec motif ; réassignation livreur/entrepôt ; drawer avec stepper 6 étapes |
| 10 | Analytics & Reports | Top 15 wilayas (volume), fréquence ruptures 52 → 32/sem (**-38 %**), taux fournisseurs, donut catégories ; bascule « Voir les données » (tableau accessible) ; export PDF/CSV ; rapports planifiés |
| 11 | System Settings | Navigation gauche (Seuils ±2 %/±5 %, Notifications, Localisation FR/AR, Cascade, Livraison/SLA, Sécurité), barre de sauvegarde collante avec résumé des changements + journalisation |
| 12 | Audit & Security Log | Badge **Immuable** (lecture seule), onglets Mouvements de stock (ADMIN_OVERRIDE surligné) et Actions administratives, expansion avant/après, IP/appareil, export CSV/PDF |
| 13 | Notifications & Escalations | Escalades non résolues (rupture totale, transfert bloqué > 24 h, cluster SLA), sélecteur de responsable, compositeur d'annonces bilingue ciblé par rôle/périmètre |
| 14 | UI States | Réseau sain, files vides, squelettes, bannière erreur/synchro dégradée, **Accès restreint**, dialogues critiques avec confirmation tapée, toasts |

## 5. Données

Admin : Nadia Cherif. RDC Nord (Alger, Rouiba), Est (Constantine, El Khroub), Ouest (Oran, Es Sénia), Sud (Ouargla). Override : Tomates fraîches 400 kg, RDC Nord → Entrepôt Tébessa - 12 (rupture imminente). Analytics : ruptures 52 → 32/sem.

## 6. Nouvelles UI proposées (ajouts)

1. **Carte de l'Algérie interactive** (58 wilayas colorées par santé), **non inversée en RTL**.
2. **Impersonation sécurisée** : bandeau permanent « Vous agissez en tant que… » + sortie en un clic, journalisée.
3. **Matrice de permissions comparative** (avant/après) lors d'un changement de rôle.
4. **Prévision de rupture** (moyenne mobile) avec jours avant rupture par wilaya.
5. **Heatmap SLA** (wilaya × heure) pour détecter les goulets.
6. **Visionneuse de diff** dans l'Audit Log + badge d'intégrité (chaîne de hachage simulée).
7. **Recherche globale** (commande, SKU, TRF, utilisateur, wilaya) dans la palette `Ctrl+K`.
8. **Vues enregistrées** et widgets de dashboard réorganisables (glisser-déposer).
9. **Flux temps réel simulé** (WebSocket mock) avec pause/reprise.
10. **Détection d'anomalies** : carte « Ajustements inhabituels cette semaine ».
11. **Raccourcis** : `Ctrl+K`, `/`, `G` puis `D` (Dashboard), `G` puis `I` (Inventory), `?` aide.

---

## 7. PROMPT ANTIGRAVITY

```
ROLE
You are a senior React + TypeScript engineer and product designer specialized in executive command-center dashboards. Build the frontend of the "ZADNA | زادنا" GLOBAL ADMINISTRATOR COMMAND CENTER, Desktop 1440px, in apps/admin of the existing monorepo. It is the React part of a MERN stack: use the shared mock API (packages/mock-api) and shared packages (tokens, ui, domain, i18n). Do not modify other apps.

SOURCE OF TRUTH
The attached PDF "Phase 2 Interface 06 Global Administrator Command Center Reference" (wins on conflict), 07_ZADNA_Architecture_Partagee_6_Interfaces.md, and this file.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind (tokens preset), React Router v6, Zustand, TanStack Query + TanStack Table v8, @dnd-kit (Kanban, dashboard widgets), React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (1.75px), Recharts, d3-geo (Algeria map), @react-pdf/renderer, papaparse, cmdk (command palette), react-hotkeys-hook, date-fns, MSW.

DESIGN SYSTEM (STRICT, never add colors or fonts)
Deep Olive #354F32 (sidebar, table headers, primary CTAs) | Fresh Green #6B8E45 (healthy indicators, AVAILABLE, positive deltas) | Warm Cream #F7F4E9 | White #FFFFFF (1px border rgba(53,79,50,0.10), radius 12–16px) | Earth Brown #A4774E (terroir/regional data, secondary chart series) | Terracotta #C85A32 (critical shortages, REJECTED, ADMIN_OVERRIDE) | Amber #D9A21B (LOW_STOCK, REQUESTED, pending, warnings) | Blue-Slate #4A6A82 (IN_TRANSIT, RESERVED, OUT_FOR_DELIVERY) | Charcoal #252A24.
CHARTS: base palette Olive, Green, Earth Brown, Cream only. Terracotta and Amber are reserved for alerts and must never be used as plain chart series.
Fonts: Sora 700/600 (titles, KPIs, charts), Inter 400/500, IBM Plex Sans Arabic. Scale: H1 28/36, H2 22/30, H3 17/24, Body 14/20, Table 13/18, Caption 12/16. 8pt grid. Sidebar 256px (collapsible 72px), top bar 64px, 12-col grid (20px gutters, 24px padding), table rows 48px (compact 40px). Lucide 1.75px. WCAG AA. Status never by color alone. Amounts "12 450 000 DA" / "12 450 000 ج.د", tabular, Western digits.

DYNAMIC & ATTRACTIVE UI (inside the design system)
- Card shadows: rest 0 2px 8px rgba(37,42,36,0.06) + border; interactive hover 0 10px 24px rgba(37,42,36,0.12) + translateY(-2px); overlays 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08).
- Buttons: Primary, Secondary, Ghost, Destructive with default, hover, pressed, focus (2px Olive ring), disabled, loading, success.
- Micro-interactions 200ms ease-out: KPI count-up, chart draw-in, live feed items slide in (pausable), network diagram node pulse on critical wilayas, drawer slide (right in LTR, left in RTL), Kanban lift/drop, toast stack, skeleton shimmer cream→white. prefers-reduced-motion fallback.
- Very subtle HeritageBackground (black line-art 4–6%: zellij, olive/dates branches, tajine, [placeholder: gandoura / Casbah / Tassili]) only in sidebar footer, page header strips and empty states. Never behind tables, charts, forms or buttons.
- Keyboard: Ctrl/Cmd+K command palette with global search (orders, SKUs, TRF, users, wilayas), "/" search, G then D Dashboard, G then I Inventory, "?" shortcuts, Esc closes overlays, focus trap.

THE 14 SCREENS (full detail in section 4): 01 Persistent Left Sidebar + Top Bar · 02 Global Overview Dashboard (4 executive KPIs, network diagram, live alert feed, top 5 at-risk wilayas) · 03 Users & RBAC Roles Manager (6 role cards, user table with scope/status/impersonate/suspend, role assignment modal with permissions preview, typed "ADMIN" to promote) · 04 Supplier Approval Queue (40/60 split, document viewer, masked RIB with logged Reveal, duplicate detection, Approve / Request corrections / Reject) · 05 Master Bilingual Product Catalog (category tree, FR/AR table, 12-month seasonality, missing translation alert, 520px drawer with Anti-Gaspi -40% rule and live struck-price preview) · 06 58-Wilaya & Warehouse Hierarchy (Table/Map/Tree, parent_rdc_id reassignment with impact preview, network consistency check 58/58 and zero orphans) · 07 Global Inventory Unified Matrix (multi-level filters, group by product or warehouse, SKU network bar, Emergency transfer / Adjust stock) · 08 Transfers & Emergency Override (Kanban REQUESTED → APPROVED → IN_TRANSIT → RECEIVED / Table, 520px drawer, Override modal with red header, before/after impact, mandatory reason, typed "OVERRIDE") · 09 Global Order & Delivery Supervision (Orders/Deliveries/Livreurs tabs, SLA timers, cancel with reason, reassign, drawer with 6-step stepper) · 10 Analytics & Reports (top 15 wilayas, stockout frequency 52 → 32/week -38%, supplier fulfillment, category donut, "View data" accessible table toggle, PDF/CSV export, scheduled reports) · 11 System Settings (thresholds ±2%/±5%, notifications, FR/AR localization, cascade, delivery/SLA, security; sticky save bar with change summary, logged to the Audit Log) · 12 Global Audit & Security Log (Immutable lock badge, tabs Stock movements with ADMIN_OVERRIDE highlighted and Admin actions, before/after expansion, IP/device, CSV/PDF export) · 13 Notifications & Escalations Center (unresolved escalations: total stockout, transfer blocked > 24h, SLA cluster; owner picker; bilingual broadcast composer targeted by role/scope) · 14 UI States (healthy-network empty state, empty queues, skeletons, error and degraded-sync banners, "Restricted access" page, critical confirm dialogs with typed confirmation, toasts).

CORE COMPONENTS (reuse from packages/ui when present; create shared ones there)
StatusPill, KpiCard, DataTable, StockBar (network SKU bar), RightDrawer 520px, Modal, ConfirmTypedDialog (type OVERRIDE / ADMIN), Kanban, NetworkDiagram, AlgeriaMap, ChartCard (with "View data" toggle), RoleCard, PermissionMatrix, DiffViewer, SplitPane (40/60), BroadcastComposer, CommandPalette, LiveSyncPill, EmptyState, Skeleton, Ltr.

BUSINESS LOGIC (use packages/domain and the shared store)
- RBAC with 6 roles (Client, Supplier, RDC Manager, Local WH Manager, Livreur, Admin). Build a role switcher in /dev/sim; the Admin app shows the "Restricted access" page for non-Admin roles. All sensitive admin actions are written to the Audit Log.
- Emergency Override: Admin only; creates the transfer directly as APPROVED, bypassing the approval queue; requires a mandatory reason and typing "OVERRIDE"; shows before/after stock impact for source and destination; writes an ADMIN_OVERRIDE movement highlighted in Terracotta in the Audit Log. Example: Tomates fraîches 400 kg, RDC Nord → Entrepôt Tébessa - 12 (imminent stockout).
- Impersonation: persistent banner "Vous agissez en tant que …" with one-click exit; logged.
- Hierarchy: each wilaya has exactly one local warehouse linked by parent_rdc_id to one of 4 RDCs. Reassigning (e.g. Biskra Est ↔ Sud) shows an impact preview (stock coverage, in-flight transfers, affected orders) before confirming; the consistency check must show 58/58 mapped and zero orphans.
- Supplier queue: Reveal RIB is logged; duplicate detection by NIF/RIB; Approve/Reject updates the supplier verification state used by apps/supplier.
- Audit Log is read-only (immutable): no edit or delete controls anywhere.
- Settings changes show a diff summary before saving and are logged.
- Algeria map is NOT mirrored in RTL (geography preserved); the rest of the UI mirrors.

NEW FEATURES TO BUILD
Interactive Algeria map (58 wilayas colored by health; use a simplified GeoJSON stored in /public/geo; if none is available create a schematic geographic tile map of 58 wilayas and note it in docs/admin-assumptions.md), secure impersonation, permission diff matrix, shortage forecast (moving average, days before stockout), SLA heatmap (wilaya × hour), audit diff viewer with simulated integrity badge, global search in the command palette, saved views and draggable dashboard widgets, simulated realtime feed (WebSocket mock) with pause/resume, anomaly card for unusual adjustments.

BILINGUAL / RTL
Language toggle sets <html lang dir>. In AR: sidebar on the right, drawers from the left, Kanban and steppers right-to-left, chevrons mirrored, charts keep numeric axes in LTR. Logical Tailwind utilities only. IDs, SKU, TRF-XXXX, REQ-XXXX, #ZDN-XXXX, plates, IPs forced LTR with <Ltr>. IBM Plex Sans Arabic, Western digits.

MOCK DATA (real Algerian content, shared mock-api)
Admin Nadia Cherif. KPIs: 1 842 active orders, 148 600 000 DA stock value, 37 pending transfers (6 urgent), 214 active deliveries (186 livreurs online). RDC Nord (Alger, Rouiba), Est (Constantine, El Khroub), Ouest (Oran, Es Sénia), Sud (Ouargla). All 58 wilayas mapped to a local warehouse and RDC. 60 users across the 6 roles, 12 suppliers in the approval queue (with duplicates), 80 catalog products FR/AR, 120 transfers, 300 orders, 200 audit entries including several ADMIN_OVERRIDE. Analytics: stockouts 52 → 32/week (-38%). No Lorem ipsum.

WORKFLOW (Planning mode; after each phase build, check console, open at 1440px in FR then AR, screenshots, fix)
P1 shell + shared packages + RBAC guard + command palette → P2 components → P3 Sidebar/TopBar + Overview + Algeria map/network diagram → P4 Inventory Matrix + Transfers + Emergency Override + Audit Log → P5 Users & RBAC + Supplier Queue → P6 Catalog + Hierarchy → P7 Orders & Deliveries supervision → P8 Analytics + Settings + Notifications → P9 UI States, realtime feed, a11y, polish. End with a walkthrough artifact (14 screens FR and AR).

ACCEPTANCE CRITERIA
- Zero TypeScript and console errors; build passes.
- Prototype flow 1 works: Dashboard (shortage alert) → Global Inventory → Transfers → Emergency Override (APPROVED) → Audit Log (ADMIN_OVERRIDE) → Notifications.
- Prototype flow 2 works: Supplier Queue → Approve → Catalog (Anti-Gaspi rule) → Wilaya Hierarchy (reassign with impact preview).
- Override impossible without reason AND typed "OVERRIDE"; Admin promotion impossible without typed "ADMIN"; Audit Log has no edit/delete.
- Charts use only Olive/Green/Earth Brown/Cream; Terracotta/Amber appear only for alerts.
- FR and AR complete, Algeria map not mirrored; axe zero serious/critical; no horizontal scroll at 1280/1440/1920.
```
