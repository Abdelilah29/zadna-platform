# ZADNA | زادنا — Documentation Frontend (Customer Storefront)

> Partie **React** du stack MERN (MongoDB · Express · React · Node).
> Source : *Phase 2 — Interface 01 — Customer Storefront UI Reference*.
> Cible : génération avec **Google Antigravity** (agent IDE) à partir des prompts `02` et `03`.

---

## 1. Vue d'ensemble

| Élément | Valeur |
|---|---|
| Produit | Marketplace algérienne : producteurs locaux ↔ consommateurs, 58 wilayas |
| Slogan AR | «بلادنا غنية بخيراتها، وزادنا يجمعها ليك» |
| Écrans | 14 (Desktop 1440px + Mobile 390px) |
| Langues | FR (LTR) + AR (RTL) |
| Monnaie | DZD (`1 250 DA` en FR, `1 250 ج.د` en AR) |
| Paiement | Cash on Delivery (COD) |
| Réservation de stock | 15 minutes avec compte à rebours |

---

## 2. Stack frontend recommandé

| Besoin | Choix | Raison |
|---|---|---|
| Build | **Vite + React 18 + TypeScript** | Rapide, simple pour un agent IA |
| Style | **Tailwind CSS 3** + variables CSS (tokens) | Respect strict du design system |
| Routing | **React Router v6** | Pages + layouts imbriqués |
| État global | **Zustand** (panier, wilaya, langue, favoris) | Léger, persistance simple |
| Données serveur | **TanStack Query** | Cache, loading, erreurs, stock live |
| Formulaires | **React Hook Form + Zod** | Checkout, adresses |
| i18n / RTL | **i18next + react-i18next** | FR/AR, `dir` dynamique |
| Animations | **Framer Motion** (+ variante `prefers-reduced-motion`) | Fly-to-cart, drawers, pop |
| Icônes | **lucide-react** (stroke 1.75) | Imposé par le design system |
| Polices | Sora, Inter, IBM Plex Sans Arabic (Google Fonts / fontsource) | Imposé |
| Mock API | **MSW** (Mock Service Worker) | Frontend fonctionnel sans backend |
| PWA | **vite-plugin-pwa** | Installation + hors-ligne |
| Tests | Vitest + Testing Library + Playwright (smoke) + axe | Accessibilité WCAG AA |

---

## 3. Structure du projet (MERN — dossier client)

```
zadna/
├─ client/                       ← FRONTEND (React)
│  ├─ public/
│  │  ├─ manifest.webmanifest
│  │  ├─ icons/
│  │  └─ heritage/               ← SVG noirs line-art (zellij, fennec, couscous, tajine…)
│  ├─ src/
│  │  ├─ app/
│  │  │  ├─ App.tsx
│  │  │  ├─ router.tsx
│  │  │  └─ providers.tsx        ← QueryClient, i18n, Toaster, Direction
│  │  ├─ styles/
│  │  │  ├─ tokens.css           ← variables CSS (couleurs, ombres, rayons)
│  │  │  ├─ globals.css
│  │  │  └─ motion.css           ← shimmer, pulse, reduced-motion
│  │  ├─ components/
│  │  │  ├─ ui/                  ← 8 composants cœur + primitives
│  │  │  │  ├─ Button.tsx
│  │  │  │  ├─ AvailabilityPill.tsx
│  │  │  │  ├─ OriginBadge.tsx
│  │  │  │  ├─ AntiGaspiBadge.tsx
│  │  │  │  ├─ UnitChip.tsx
│  │  │  │  ├─ QuantityStepper.tsx
│  │  │  │  ├─ StockReservationBadge.tsx
│  │  │  │  ├─ Skeleton.tsx
│  │  │  │  ├─ Toast.tsx
│  │  │  │  ├─ Drawer.tsx        ← drawer desktop / bottom-sheet mobile
│  │  │  │  └─ Modal.tsx
│  │  │  ├─ product/
│  │  │  │  ├─ ProductCard.tsx
│  │  │  │  ├─ QuickViewModal.tsx
│  │  │  │  └─ ProductGallery.tsx
│  │  │  ├─ layout/
│  │  │  │  ├─ DesktopNavbar.tsx
│  │  │  │  ├─ MobileTopBar.tsx
│  │  │  │  ├─ BottomTabBar.tsx
│  │  │  │  ├─ Footer.tsx
│  │  │  │  ├─ HeritageBackground.tsx
│  │  │  │  └─ WhatsAppFab.tsx
│  │  │  └─ feedback/
│  │  │     ├─ EmptyState.tsx
│  │  │     ├─ ErrorBanner.tsx
│  │  │     └─ OfflineBanner.tsx
│  │  ├─ features/
│  │  │  ├─ cart/                ← store, CartDrawer, CartLine, PromoCode
│  │  │  ├─ checkout/            ← CheckoutStepper, AddressStep, SlotStep, PaymentStep
│  │  │  ├─ alternatives/        ← AlternativesDrawer, AlternativeItem
│  │  │  ├─ orders/              ← OrdersTabs, OrderTracker, DriverCard, LiveMap
│  │  │  ├─ profile/             ← AddressBook, LoyaltyBar
│  │  │  ├─ notifications/       ← NotificationFeed
│  │  │  ├─ wilaya/              ← WilayaPickerModal, wilayas.ts (58)
│  │  │  ├─ search/              ← SmartSearch (FR/AR, historique, voix)
│  │  │  └─ favorites/
│  │  ├─ pages/
│  │  │  ├─ HomePage.tsx                 (03)
│  │  │  ├─ ListingPage.tsx              (04)
│  │  │  ├─ ProductPage.tsx              (05)
│  │  │  ├─ CheckoutPage.tsx             (08)
│  │  │  ├─ OrderConfirmationPage.tsx    (09)
│  │  │  ├─ OrdersPage.tsx               (10)
│  │  │  ├─ ProfilePage.tsx              (11)
│  │  │  ├─ NotificationsPage.tsx        (12)
│  │  │  └─ FeedbackShowcasePage.tsx     (14, dev only)
│  │  ├─ lib/
│  │  │  ├─ api.ts               ← client axios/fetch (VITE_API_URL)
│  │  │  ├─ format.ts            ← formatDZD(), formatKg()
│  │  │  ├─ cn.ts
│  │  │  └─ a11y.ts
│  │  ├─ i18n/
│  │  │  ├─ index.ts
│  │  │  ├─ fr.json
│  │  │  └─ ar.json
│  │  ├─ mocks/                  ← MSW handlers + données algériennes
│  │  │  ├─ handlers.ts
│  │  │  └─ data/ products.ts · producers.ts · orders.ts · wilayas.ts
│  │  ├─ types/                  ← Product, Order, Address, Wilaya…
│  │  └─ main.tsx
│  ├─ tailwind.config.ts
│  ├─ vite.config.ts
│  └─ package.json
├─ server/                       ← BACKEND (Express + Mongoose) — phase suivante
└─ docs/
```

---

## 4. Design tokens

### 4.1 `styles/tokens.css`

```css
:root {
  --olive: #354F32;        /* Primary */
  --green: #6B8E45;        /* Secondary / AVAILABLE */
  --cream: #F7F4E9;        /* Canvas */
  --surface: #FFFFFF;      /* Cards */
  --earth: #A4774E;        /* Origin badge */
  --terracotta: #C85A32;   /* Anti-Gaspi / OUT_OF_STOCK / alerts */
  --charcoal: #252A24;     /* Text & prices */
  --amber: #D9A21B;        /* LOW_STOCK only */

  --border: rgba(53,79,50,0.10);
  --border-hover: rgba(53,79,50,0.25);

  --shadow-rest:    0 2px 8px rgba(37,42,36,0.06);
  --shadow-hover:   0 10px 24px rgba(37,42,36,0.12);
  --shadow-pressed: 0 1px 3px rgba(37,42,36,0.10);
  --shadow-overlay: 0 16px 48px rgba(37,42,36,0.18);
  --shadow-sticky:  0 4px 16px rgba(37,42,36,0.08);

  --radius-card: 16px;
  --radius-btn: 12px;
  --ease: cubic-bezier(0.0, 0, 0.2, 1);
  --dur: 200ms;
}
@media (prefers-reduced-motion: reduce) {
  * { animation: none !important; transition-duration: 1ms !important; }
}
```

### 4.2 `tailwind.config.ts` (extrait)

```ts
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        olive: "#354F32", green: "#6B8E45", cream: "#F7F4E9",
        earth: "#A4774E", terracotta: "#C85A32",
        charcoal: "#252A24", amber: "#D9A21B",
      },
      fontFamily: {
        sora: ["Sora", "sans-serif"],
        inter: ["Inter", "sans-serif"],
        arabic: ["IBM Plex Sans Arabic", "sans-serif"],
      },
      borderRadius: { card: "16px", btn: "12px" },
      boxShadow: {
        rest: "var(--shadow-rest)", hover: "var(--shadow-hover)",
        pressed: "var(--shadow-pressed)", overlay: "var(--shadow-overlay)",
        sticky: "var(--shadow-sticky)",
      },
      maxWidth: { page: "1280px" },
    },
  },
};
```

### 4.3 Typographie

| Niveau | Desktop | Mobile |
|---|---|---|
| H1 | 40/48 | 28/34 |
| H2 | 28/36 | — |
| H3 | 20/28 | — |
| Body | 16/24 | — |
| Small | 14/20 | — |
| Caption | 12/16 | — |

Sora 700/600 = titres, prix, logo · Inter 400/500 = corps · IBM Plex Sans Arabic = AR.

---

## 5. Composants réutilisables — API proposée

| Composant | Props principales | Règles |
|---|---|---|
| `Button` | `variant: primary|secondary|ghost|destructive`, `loading`, `disabled`, `icon` | États : default, hover, pressed, focus, disabled, loading, success |
| `AvailabilityPill` | `status: AVAILABLE|LOW_STOCK|OUT_OF_STOCK` | Toujours **icône + texte** ; Amber réservé à LOW_STOCK |
| `OriginBadge` | `wilaya: {name, code}` | Earth Brown + `MapPin`, ex. « Biskra · 07 » |
| `AntiGaspiBadge` | `discount`, `oldPrice`, `endsAt?` | Terracotta, ancien prix barré, countdown |
| `UnitChip` | `unit: 'UNIT'|'WEIGHT'` | « UNIT » ou « WEIGHT · kg » |
| `QuantityStepper` | `unit`, `value`, `onChange`, `max` | Pas **+1** (UNIT), **+0,5 kg** (WEIGHT) ; label d'unité |
| `ProductCard` | `product`, `onQuickView` | Photo 4:3, titre FR, sous-titre AR, prix, badges, pill, favori |
| `StockReservationBadge` | `expiresAt`, `onExpire` | Anneau 15 min ; alerte Terracotta à l'expiration |
| `Drawer` | `side`, `width` | 440px (alternatives), 420px (panier) ; bottom-sheet mobile ; côté inversé en RTL |

---

## 6. Routes et mapping des 14 écrans

| # | Écran | Route / mécanisme | Fichier |
|---|---|---|---|
| 01 | Navbar sticky desktop | Layout global | `layout/DesktopNavbar.tsx` |
| 02 | Navigation mobile | Layout global | `layout/MobileTopBar.tsx` + `BottomTabBar.tsx` |
| 03 | Accueil (Hero + catégories) | `/` | `pages/HomePage.tsx` |
| 04 | Listing & recherche | `/produits?cat=&wilaya=&q=` | `pages/ListingPage.tsx` |
| 05 | Détail produit | `/produit/:slug` | `pages/ProductPage.tsx` |
| 06 | Tiroir alternatives | Drawer global (store UI) | `features/alternatives/` |
| 07 | Panier slide-over | Drawer global | `features/cart/CartDrawer.tsx` |
| 08 | Checkout | `/checkout` | `pages/CheckoutPage.tsx` |
| 09 | Confirmation | `/commande/:id/confirmation` | `pages/OrderConfirmationPage.tsx` |
| 10 | Mes commandes & suivi | `/commandes`, `/commandes/:id` | `pages/OrdersPage.tsx` |
| 11 | Profil & adresses | `/profil` | `pages/ProfilePage.tsx` |
| 12 | Notifications | `/notifications` | `pages/NotificationsPage.tsx` |
| 13 | Sélecteur de wilaya | Modal global | `features/wilaya/WilayaPickerModal.tsx` |
| 14 | États de feedback | Composants partagés + `/dev/feedback` | `components/feedback/` |

Flux prototype : **Accueil → Listing → PDP → Alternatives → Panier → Checkout → Confirmation → Suivi**.

---

## 7. Fond « Patrimoine algérien » (`HeritageBackground`)

- Calque SVG **noir monochrome**, opacité **4–8 %**, derrière le contenu (`z-index:-1`, `pointer-events:none`).
- Motifs : zellij (pattern principal répété), fennec, couscous (gasaa), tajine, branche de dattes, olivier, thé à la menthe, khobz, motifs amazighs, poterie kabyle, **[élément à préciser : gandoura / Casbah / Tassili]**.
- Utilisé dans : Hero, bande catégories, états vides, en-têtes de tiroirs, confirmation, footer, motif d'angle fixe.
- **Jamais** derrière du texte dense, prix, formulaires ou boutons (contraste WCAG AA).
- Parallaxe douce 8–12 px, **desktop hero uniquement**, désactivée si `prefers-reduced-motion`.
- Miroir en RTL (`[dir=rtl] .heritage { transform: scaleX(-1) }` ou composition dédiée).

---

## 8. Internationalisation et RTL

```ts
// providers.tsx : synchroniser la direction
useEffect(() => {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}, [lang]);
```

- Utiliser les **propriétés logiques** Tailwind : `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`.
- Chevrons / flèches : `rtl:rotate-180`. Steppers et barres de progression inversés.
- Tiroirs : droite en LTR, **gauche en RTL**.
- Police : `font-arabic` quand `lang=ar`. Titre AR affiché en principal.
- Prix : `formatDZD(1250, 'fr') → "1 250 DA"` · `formatDZD(1250, 'ar') → "1 250 ج.د"` (chiffres occidentaux).

---

## 9. État global (Zustand)

| Store | Contenu |
|---|---|
| `useCartStore` | `lines[]`, `add`, `setQty`, `remove`, `promo`, `reservationExpiresAt` (persisté) |
| `useLocaleStore` | `lang: 'fr'|'ar'` |
| `useWilayaStore` | `wilaya` (défaut Annaba 23) |
| `useFavoritesStore` | `ids[]` |
| `useUiStore` | `cartOpen`, `alternativesFor`, `wilayaPickerOpen`, `quickViewId` |

---

## 10. Contrat d'API attendu (Express, pour la phase backend)

Base : `VITE_API_URL=http://localhost:5000/api`

| Méthode | Endpoint | Usage |
|---|---|---|
| GET | `/products?cat&wilaya&availability&min&max&antiGaspi&unit&q&page` | Listing |
| GET | `/products/:slug` | PDP + stock entrepôt local |
| GET | `/products/:id/alternatives?wilaya=` | Tiroir alternatives |
| POST | `/stock/reserve` | Réservation 15 min `{lines, wilaya}` → `{expiresAt}` |
| GET | `/producers/:id` | Carte producteur |
| GET | `/wilayas` | 58 wilayas |
| POST | `/orders` | Création (COD) |
| GET | `/orders`, `/orders/:id` | Suivi |
| POST | `/orders/:id/reorder` | Recommander |
| GET/POST/PUT/DELETE | `/me/addresses` | Adresses |
| GET | `/notifications` · PATCH `/notifications/read-all` | Notifications |
| POST | `/auth/login` · `/auth/register` | JWT |

### Types clés

```ts
type Unit = "UNIT" | "WEIGHT";
type Stock = "AVAILABLE" | "LOW_STOCK" | "OUT_OF_STOCK";
type OrderStatus = "PENDING"|"CONFIRMED"|"PREPARING"|"READY"|"OUT_FOR_DELIVERY"|"DELIVERED"|"CANCELLED";

interface Product {
  id: string; slug: string; titleFr: string; titleAr: string;
  price: number; unit: Unit; stock: Stock; warehouseQty: number;
  originWilaya: { code: string; name: string };
  antiGaspi?: { percent: number; oldPrice: number; endsAt: string };
  images: string[]; producerId: string; category: string;
}
```

---

## 11. Fonctionnalités additionnelles incluses

Favoris + Quick View · recherche intelligente FR/AR (historique, voix) · calendrier de saison · histoires de producteurs · countdown Anti-Gaspi + barre de stock · Panier de la semaine · Recommander en 1 clic · suivi live avec carte · points « Baraka Zadna » · bouton WhatsApp flottant · bannière Ramadan/fêtes · avis avec photos « Achat vérifié » · onboarding wilaya · PWA + hors-ligne.

---

## 12. Accessibilité (critères d'acceptation)

- Contraste WCAG AA vérifié (axe) sur toutes les pages.
- Statut jamais transmis par la couleur seule (icône + texte).
- Cibles tactiles mobiles ≥ 44 px.
- Focus visible : anneau **2 px Olive** avec offset 2 px.
- Transitions 200 ms ease-out ; variante `prefers-reduced-motion`.
- Navigation clavier complète (drawers : focus trap + `Esc`).

---

## 13. Installation et scripts

```bash
npm create vite@latest client -- --template react-ts
cd client
npm i react-router-dom zustand @tanstack/react-query react-hook-form zod @hookform/resolvers \
      i18next react-i18next framer-motion lucide-react clsx tailwind-merge axios
npm i -D tailwindcss postcss autoprefixer msw vite-plugin-pwa vitest @testing-library/react \
         @playwright/test @axe-core/playwright
npx tailwindcss init -p
npx msw init public/
```

| Script | Rôle |
|---|---|
| `npm run dev` | Dev avec MSW actif |
| `npm run build` | Build prod + PWA |
| `npm run test` | Vitest |
| `npm run e2e` | Playwright + axe |

---

## 14. Plan de livraison recommandé (pour l'agent)

1. **Fondations** : Vite, Tailwind, tokens, polices, i18n, direction RTL, providers.
2. **Composants cœur** (8) + page de démonstration `/dev/components`.
3. **Layouts** : Navbar desktop, top/bottom bar mobile, `HeritageBackground`, WhatsApp FAB.
4. **Pages 03 → 05** : Accueil, Listing, PDP (données MSW).
5. **Drawers** : Alternatives (06), Panier (07), Wilaya (13).
6. **Tunnel** : Checkout (08), Confirmation (09).
7. **Compte** : Commandes (10), Profil (11), Notifications (12).
8. **Feedback** (14), PWA, hors-ligne, tests a11y.

---

## 15. Points à confirmer

- Motif patrimonial « lagenrina » à préciser (gandoura, Casbah, Tassili…).
- Source des photos produits (banque libre de droits ou photos producteurs).
- Fournisseur de carte pour le suivi live (Leaflet + OpenStreetMap recommandé, gratuit).
