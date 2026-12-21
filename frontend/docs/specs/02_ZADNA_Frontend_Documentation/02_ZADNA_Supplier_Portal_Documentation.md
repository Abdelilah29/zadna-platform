# ZADNA | زادنا — Documentation Frontend · Portail Fournisseur (B2B Desktop 1440px)

> Interface 02 du projet. Même design system que le Customer Storefront (Interface 01), densité « tableau de bord ».
> Source : *Phase 2 — Interface 02 — Supplier Portal Reference*. Prompt associé : `05_PROMPT_Antigravity_Supplier_Desktop.md`.

---

## 1. Vue d'ensemble

| Élément | Valeur |
|---|---|
| Public | Agriculteurs, producteurs, coopératives et fournisseurs algériens |
| Objectif | Soumettre des produits, proposer des prix (DZD), suivre les livraisons vers les 4 RDC |
| RDC (Centres de Distribution Régionaux) | **Nord** (Alger, Rouiba) · **Est** (Constantine, El Khroub) · **Ouest** (Oran, Es Sénia) · **Sud** (Ouargla) |
| Cible écran | Desktop 1440px uniquement (pas de version mobile) |
| Langues | FR (LTR) + AR (RTL) |
| Fournisseur de démo | Coopérative El Amel, Biskra (07), Vérifié |
| Écrans | 8 |

---

## 2. Stack et organisation dans le projet MERN

Même stack que l'Interface 01 : Vite + React 18 + TypeScript, Tailwind, React Router v6, Zustand, TanStack Query, React Hook Form + Zod, i18next, Framer Motion, lucide-react, MSW.

**Ajouts spécifiques au portail :**

| Besoin | Choix |
|---|---|
| Tableaux (tri, sélection, pagination) | **TanStack Table v8** |
| Sparklines / graphiques KPI | **Recharts** |
| Reçus PDF | **@react-pdf/renderer** (ou jsPDF) |
| Export ZIP des reçus | **JSZip** + file-saver |
| Export CSV | **papaparse** |
| QR code du reçu | **qrcode.react** |
| Mini-carte RDC | **Leaflet + react-leaflet** (OpenStreetMap) |
| Dropzones | **react-dropzone** |
| Dates | **date-fns** (locales fr, ar-DZ) |

**Emplacement recommandé :** application séparée dans le même dépôt, avec les tokens partagés.

```
zadna/
├─ client/                  ← Customer Storefront (Interface 01)
├─ supplier/                ← Supplier Portal (Interface 02)  ← CE DOCUMENT
├─ packages/
│  └─ ui/                   ← (optionnel) tokens + composants partagés
├─ server/                  ← Express + Mongoose (phase suivante)
└─ docs/
```

Si le partage de paquet est trop lourd au départ, copier `tokens.css` et `tailwind.config.ts` du `client/` dans `supplier/`.

### Structure interne de `supplier/`

```
supplier/src/
├─ app/                 App.tsx · router.tsx · providers.tsx (Query, i18n, Direction, Toaster)
├─ styles/              tokens.css · globals.css · motion.css
├─ components/
│  ├─ ui/               StatusPill · VerificationBadge · RdcTag · OriginTag · KpiCard · DataTable
│  │                    FormControls/ (BilingualInput, UnitToggle, Dropzone, RdcSegmented, MaskedRib)
│  │                    HorizontalStepper · AlertBanner · Button · RightDrawer · Toast · EmptyState
│  │                    Skeleton · ConfirmDialog
│  ├─ layout/           Sidebar · TopBar · PageShell · HeritageBackground
│  └─ charts/           Sparkline
├─ features/
│  ├─ auth/             session, supplier profile store
│  ├─ registration/     RegistrationForm (A–D), ProgressRail, SaveBar
│  ├─ dashboard/        GreetingBlock, PendingBanner, RecentOrdersTable, UpcomingDeliveries
│  ├─ submission/       SubmissionForm, LivePreview, MarketRange
│  ├─ requests/         RequestsTable, StatusTabs, Filters, BulkBar, CsvExport
│  ├─ drawer/           RequestDrawer, DeliveryPlanCard, ActivityFeed
│  ├─ history/          HistoryTable, TotalsStrip, ReceiptModal, ZipExport
│  └─ notifications/
├─ pages/               RegistrationPage · DashboardPage · SubmitProductPage · RequestsPage
│                       HistoryPage · NotificationsPage · ProfilePage · DeliverySchedulePage · UiStatesPage(dev)
├─ lib/                 api.ts · format.ts (formatDZD, formatKg) · ltrGuard.ts · workflow.ts
├─ i18n/                fr.json · ar.json
├─ mocks/               MSW handlers + données (suppliers, requests, rdc, wilayas, products)
└─ types/
```

---

## 3. Design tokens

Identiques à l'Interface 01 (voir `01_ZADNA_Frontend_Documentation.md`, section 4), avec ces **différences** :

| Sujet | Interface 01 (Storefront) | Interface 02 (Portail) |
|---|---|---|
| Amber `#D9A21B` | LOW_STOCK uniquement | **REQUESTED, validation en attente, écart quantité** |
| Terracotta `#C85A32` | Anti-Gaspi, rupture | **REJECTED, alertes urgentes, actions destructives** |
| Fresh Green `#6B8E45` | AVAILABLE | **APPROVED / RECEIVED, croissance KPI, progression stepper** |
| Olive `#354F32` | CTA, navigation | **Sidebar gauche (texte crème), CTA, en-têtes de tableaux** |

### Typographie et grille

| Niveau | Taille/Interligne |
|---|---|
| H1 | 32/40 |
| H2 | 24/32 |
| H3 | 18/26 |
| Body | 15/22 |
| Table | 14/20 |
| Caption | 12/16 |

- Sora 700/600 : titres, KPI, logo. Inter 400/500 : corps, tableaux, formulaires. IBM Plex Sans Arabic : AR.
- **Chiffres tabulaires** alignés à droite : `font-variant-numeric: tabular-nums`.
- Layout : sidebar fixe **264px** (rétractable **72px**) + zone fluide 12 colonnes, gouttières 24px, padding page 32px.
- Lignes de tableau **56px**, en-tête **44px**. Icônes Lucide 1.75px. Grille 8pt.

### Ombres (cartes)

| État | Valeur |
|---|---|
| Repos | `0 2px 8px rgba(37,42,36,0.06)` + bordure `rgba(53,79,50,0.10)` |
| Survol | `0 10px 24px rgba(37,42,36,0.12)`, `translateY(-2px)` (cartes interactives uniquement) |
| Tiroir / modale | `0 16px 48px rgba(37,42,36,0.18)` |
| Barres collantes | `0 4px 16px rgba(37,42,36,0.08)` |

---

## 4. Workflow des statuts (logique métier)

```
REQUESTED ──► APPROVED ──► IN_TRANSIT ──► RECEIVED
    │
    └──► REJECTED  (terminal, depuis REQUESTED uniquement)
```

| Statut | Icône | Couleur | Qui le déclenche | Actions fournisseur |
|---|---|---|---|---|
| REQUESTED | ⏱ Clock | Amber | Fournisseur | Modifier, Annuler la demande |
| APPROVED | ✓ CheckCircle | Green | ZADNA | **Marquer comme expédié** |
| IN_TRANSIT | 🚚 Truck | Olive/Green | Fournisseur | Voir le suivi, contacter le RDC |
| RECEIVED | 📦 PackageCheck | Green | ZADNA (RDC) | Télécharger le reçu (PDF) |
| REJECTED | ✕ XCircle | Terracotta | ZADNA | Corriger et resoumettre (motif affiché) |

### `lib/workflow.ts` (source unique de vérité)

```ts
export type SupplyStatus = "REQUESTED"|"APPROVED"|"IN_TRANSIT"|"RECEIVED"|"REJECTED";

export const transitions: Record<SupplyStatus, { to: SupplyStatus; by: "SUPPLIER"|"ZADNA" }[]> = {
  REQUESTED:  [{ to: "APPROVED", by: "ZADNA" }, { to: "REJECTED", by: "ZADNA" }],
  APPROVED:   [{ to: "IN_TRANSIT", by: "SUPPLIER" }],
  IN_TRANSIT: [{ to: "RECEIVED", by: "ZADNA" }],
  RECEIVED:   [],
  REJECTED:   [],
};

export const supplierActions: Record<SupplyStatus, string[]> = {
  REQUESTED:  ["edit", "cancel"],
  APPROVED:   ["markDispatched"],
  IN_TRANSIT: ["viewTracking", "contactRdc"],
  RECEIVED:   ["downloadReceipt"],
  REJECTED:   ["fixAndResubmit"],
};
```

**Règles :**
- Le fournisseur ne peut déclencher que `APPROVED → IN_TRANSIT`. Les autres transitions sont simulées par des outils de démo (`/dev/simulate`) tant que l'interface ZADNA admin n'existe pas.
- « Mark as Dispatched » est **désactivé** tant que date, immatriculation et chauffeur ne sont pas renseignés.
- Annuler, supprimer ou resoumettre : **dialogue de confirmation** obligatoire.

---

## 5. Les 12 composants

| # | Composant | Détails |
|---|---|---|
| 1 | `StatusPill` | Icône + texte obligatoires, 5 statuts |
| 2 | `VerificationBadge` | Unverified, Pending, Verified, Rejected |
| 3 | `RdcTag` | Nord/Est/Ouest/Sud + MapPin |
| 4 | `OriginTag` | Earth Brown, « Biskra · 07 » |
| 5 | `KpiCard` | Puce icône, label, chiffre Sora, delta tendance, sparkline |
| 6 | `DataTable` | En-tête Olive collant, tri, cases à cocher, actions de ligne, pagination 10/25/50 |
| 7 | `FormControls` | Saisie bilingue FR \| AR, toggle UNIT / kg, dropzone, sélecteur RDC segmenté, RIB masqué |
| 8 | `HorizontalStepper` | 4 étapes, étape active pulsée |
| 9 | `AlertBanner` | Variantes Amber, Green, Terracotta |
| 10 | `Button` | Primary, Secondary, Ghost, Destructive × default/hover/pressed/disabled/loading |
| 11 | `RightDrawer` | 520px, header et footer collants ; depuis la gauche en RTL |
| 12 | `Toast` + `EmptyState` | Toasts empilés ; états vides illustrés (caisse olives/dattes) |

---

## 6. Écrans, routes et données

| # | Écran | Route | Notes |
|---|---|---|---|
| 01 | Sidebar + barre haute | Layout global | Olive 264px/72px, chip « Vérifié », badge sur Supply Requests, slogan AR, bascule FR\|AR |
| 02 | Vérification & inscription | `/inscription` | Sections A–D, rail de progression, barre de sauvegarde collante |
| 03 | Dashboard | `/` | Salutation, bannière Amber, 4 KPI, 8 dernières commandes, prochaines livraisons |
| 04 | Soumission produit | `/produits/nouveau` | 2 colonnes, aperçu live, fourchette de marché |
| 05 | Demandes d'approvisionnement | `/demandes` | Onglets avec compteurs, filtres, export CSV, actions groupées |
| 06 | Tiroir de détail | `/demandes/:id` (drawer) | Stepper, planification, mini-carte, CTA collant |
| 07 | Historique | `/historique` | Totaux, écarts qté, reçu PDF, ZIP, modale QR |
| 08 | États UI | Composants partagés + `/dev/ui-states` | Bannières, squelettes, erreurs, hors-ligne |

Navigation sidebar : Dashboard · Mes produits / Soumettre · Demandes (badge) · Livraisons & suivi · Historique · Profil société · Notifications.

### Formulaire d'inscription (écran 02)

| Section | Champs | Validation |
|---|---|---|
| A | Raison sociale, type de producteur, NIF, NIS, wilaya, commune | NIF/NIS requis |
| B | Dropzones : Registre de commerce, Carte fellah, NIF, Bio/ISO (optionnel) | PDF/JPG/PNG, taille max |
| C | RIB 20 chiffres | Masqué + validé (20 chiffres) |
| D | Récapitulatif + soumission | Lecture seule après envoi (« Pending review ») |

Parcours : `Unverified → Pending → Verified | Rejected`.

### Données de référence (MSW)

| ID | Produit | Qté / Prix | RDC | Statut |
|---|---|---|---|---|
| REQ-2417 | Dattes Deglet Nour | 500 kg · 1 250 DA/kg | Est | REQUESTED |
| REQ-2409 | Huile d'olive | 200 u. · 1 800 DA | Nord | APPROVED |
| REQ-2398 | Tomates fraîches | 1 200 kg · 140 DA/kg | Ouest | IN_TRANSIT |
| REQ-2377 | Miel de jujubier | 150 u. · 3 200 DA | Sud | RECEIVED |
| REQ-2361 | Lben | 300 u. · 150 DA | Nord | REJECTED (motif prix) |

Ajouter au moins 30 demandes au total, 126 livraisons reçues dans l'historique (total 842 300 DA), plaque `12345 118 23`, les 58 wilayas.

---

## 7. RTL et accessibilité

- Mode AR : sidebar à **droite**, drawer depuis la **gauche**, stepper de droite à gauche, chevrons inversés.
- Prix : `12 500 DA` (FR) / `12 500 ج.د` (AR), chiffres occidentaux.
- Valeurs latines (plaques, IDs `REQ-2417`, RIB, NIF) **forcées en LTR** : composant `<Ltr>` avec `dir="ltr"` et `unicode-bidi: isolate`.
- Propriétés logiques Tailwind uniquement (`ms/me/ps/pe/start/end`).
- Focus ring 2px Olive, WCAG AA, navigation clavier complète, focus trap dans les drawers/modales, `Esc` ferme.
- Statut jamais par la couleur seule. `prefers-reduced-motion` respecté.

---

## 8. Fonctionnalités additionnelles proposées

1. Palette de commandes `Ctrl/⌘ + K` (aller à une demande, soumettre un produit).
2. Brouillon automatique du formulaire de soumission (sauvegarde locale).
3. Fourchette de prix du marché avec indicateur « dans / au-dessus / en dessous ».
4. Vues de filtres enregistrées dans la table des demandes.
5. Calendrier des livraisons (vue mois) en plus de la liste.
6. Notifications temps réel simulées (approbation, rejet, réception).
7. Score de fiabilité fournisseur (livraisons à temps, écarts de quantité).
8. Duplication d'une demande passée (« Renouveler »).
9. Fond « patrimoine » discret (zellij 4–6 %) dans sidebar, en-têtes et états vides, jamais derrière les tableaux ni formulaires.
10. Aide contextuelle et lien WhatsApp support ZADNA.

---

## 9. Contrat d'API (Express, phase backend)

Base : `VITE_API_URL=http://localhost:5000/api/supplier`

| Méthode | Endpoint | Usage |
|---|---|---|
| POST | `/auth/login` | Connexion fournisseur (JWT) |
| GET/PUT | `/me` | Profil société |
| POST | `/verification` | Soumission du dossier (multipart) |
| GET | `/verification/status` | Unverified/Pending/Verified/Rejected |
| GET | `/dashboard` | KPI, 8 dernières demandes, prochaines livraisons |
| GET | `/market-price?product=&unit=` | Fourchette de marché |
| POST | `/requests` | Soumettre produit + prix (multipart photos) |
| GET | `/requests?status&rdc&from&to&category&q&page&limit` | Liste |
| GET | `/requests/:id` | Détail + activité |
| PUT | `/requests/:id` | Modifier (REQUESTED) |
| POST | `/requests/:id/cancel` | Annuler (REQUESTED) |
| POST | `/requests/:id/resubmit` | Corriger et resoumettre (REJECTED) |
| POST | `/requests/:id/dispatch` | `{date, plate, driver}` → IN_TRANSIT |
| GET | `/requests/:id/receipt.pdf` | Reçu (RECEIVED) |
| POST | `/history/receipts.zip` | `{ids[]}` |
| GET | `/history?from&to&rdc&product` | Historique + totaux |
| GET | `/notifications` | Notifications |

---

## 9bis. Types clés

```ts
type Rdc = "NORD" | "EST" | "OUEST" | "SUD";
type Verification = "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED";

interface SupplyRequest {
  id: string;                // "REQ-2417"
  productFr: string; productAr: string;
  category: string; originWilaya: { code: string; name: string };
  qty: number; unit: "UNIT" | "WEIGHT";
  unitPrice: number;         // DZD
  rdc: Rdc; deliveryDate: string; shelfLifeDays: number;
  status: SupplyStatus; rejectionReason?: string;
  dispatch?: { date: string; plate: string; driver: string };
  receivedQty?: number;      // écart avec qty => drapeau Amber
  photos: string[]; createdAt: string;
}
```

---

## 10. Plan de livraison pour l'agent

1. Fondations (Vite, tokens, polices, i18n/RTL, MSW, `workflow.ts`).
2. Les 12 composants + page `/dev/components`.
3. Layout : Sidebar + TopBar + `HeritageBackground`.
4. Dashboard (03) et Table des demandes (05).
5. Tiroir de détail (06) avec transitions de statut.
6. Soumission de produit (04) avec aperçu live.
7. Inscription/vérification (02).
8. Historique, reçus PDF, ZIP, QR (07).
9. États UI (08), notifications, a11y, polish.

---

## 11. Critères d'acceptation

- Les 8 écrans en 1440px, FR et AR, conformes au PDF.
- Parcours complet : Inscription → Pending → Dashboard → Soumettre → Demandes (REQUESTED) → Drawer (APPROVED) → Mark as Dispatched (IN_TRANSIT) → RECEIVED → Reçu PDF.
- Seules les transitions autorisées par `workflow.ts` sont possibles.
- Aucune couleur hors tokens ; Amber seulement pour REQUESTED/en attente/écarts.
- axe : zéro violation grave/critique ; Lighthouse accessibilité ≥ 95.
