# PROMPT 02 — ZADNA Frontend · Mobile App (390px, PWA)

> Coller tel quel dans Antigravity (Agent Manager / Planning mode).
> Joindre aussi : `01_ZADNA_Frontend_Documentation.md` et le PDF de référence UI.

```
ROLE
You are a senior React + TypeScript engineer and UI motion specialist. Build the MOBILE-FIRST frontend (390px viewport, installable PWA) of "ZADNA | زادنا", an Algerian marketplace connecting local producers and consumers across 58 wilayas. This is the React part of a MERN stack (the Express/Mongo backend comes later), so use a mock API now and keep an API layer ready to switch.

SOURCE OF TRUTH
Read first: 01_ZADNA_Frontend_Documentation.md and the attached PDF "Phase 2 Interface 01 Customer Storefront UI Reference". Follow them strictly. If anything conflicts, the PDF wins.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind CSS (tokens from the doc), React Router v6, Zustand, TanStack Query, React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (stroke 1.75), MSW for mock API, vite-plugin-pwa. Folder structure exactly as in section 3 of the documentation, inside /client.

DESIGN SYSTEM (STRICT, never add colors or fonts)
Deep Olive #354F32 | Fresh Green #6B8E45 | Warm Cream #F7F4E9 | White #FFFFFF (1px border rgba(53,79,50,0.10)) | Earth Brown #A4774E | Terracotta #C85A32 | Charcoal #252A24 | Amber #D9A21B (LOW_STOCK only).
Fonts: Sora 700/600 (titles, prices, logo), Inter 400/500 (body), IBM Plex Sans Arabic (AR).
Scale: H1 28/34 on mobile, H2 28/36, H3 20/28, Body 16/24, Small 14/20, Caption 12/16.
8pt grid, 4 columns, 16px margins, min touch target 44px, card radius 12–16px, button radius 12px, pill badges, WCAG AA.
Status is NEVER shown by color alone: always icon + text.

MOBILE SPECIFICS
- Top bar: logo ZADNA | زادنا, Wilaya pill (📍 Annaba - 23, Olive outline), notification bell, search field below.
- Bottom tab bar, 5 tabs: Accueil · Catégories · Recherche · Panier (live badge) · Profil. Active tab = filled Olive icon + label. Safe-area padding (env(safe-area-inset-bottom)).
- Product grid: 2 columns. Filters in a bottom-sheet (Catégorie, Wilaya d'origine, Disponibilité, Prix, Anti-Gaspi, Unité).
- Drawers become bottom-sheets: Alternatives, Cart (85% height), Wilaya picker, Quick View. Drag-to-dismiss handle.
- PDP: sticky bottom CTA bar with stepper + "Ajouter au panier".
- Orders tracking: VERTICAL stepper. Notifications: swipe actions (mark read / delete).
- Floating WhatsApp button above the tab bar (bottom-end corner, mirrored in RTL).
- PWA: manifest, icons, offline banner, install prompt card.

DYNAMIC & ATTRACTIVE UI
1. HERITAGE BACKGROUND: component <HeritageBackground/> rendering BLACK monochrome line-art SVGs at 4–8% opacity on the cream canvas: zellij star tessellation (main pattern), fennec fox, couscous bowl, tajine, dates branch, olive branch, mint tea set, khobz, Amazigh symbols, Kabyle pottery, plus [placeholder: gandoura / Casbah arches / Tassili]. Create the SVG assets yourself in /public/heritage. Use in hero, category strip, empty states, sheet headers, confirmation, footer. NEVER behind dense text, prices, forms or buttons. Mirror in RTL.
2. SHADOWS on every card: rest 0 2px 8px rgba(37,42,36,0.06); pressed 0 1px 3px rgba(37,42,36,0.10); overlays 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08). (Hover lift applies on devices with hover only: @media (hover:hover).)
3. INTERACTIVE BUTTONS with all states: default, pressed (scale 0.98), focus (2px Olive ring, 2px offset), disabled, loading (spinner + label), success (check morph). Tap ripple.
4. MICRO-INTERACTIONS: add-to-cart thumbnail flies to the cart tab + badge bounce + toast; favorite heart pop; quantity stepper number roll; live availability pill subtle pulse; skeleton shimmer cream→white; sheets slide 200ms ease-out. Honor prefers-reduced-motion (fades only).
5. Snap carousels with peeking cards, rounded section dividers with zellij edge, olive gradient hero with large AR slogan «بلادنا غنية بخيراتها، وزادنا يجمعها ليك».

8 CORE COMPONENTS (build and showcase at /dev/components)
AvailabilityPill (AVAILABLE ✓ / LOW_STOCK ⚠ "Bientôt dispo" / OUT_OF_STOCK ✕), OriginBadge (Earth Brown + MapPin, "Biskra · 07"), AntiGaspiBadge (-40% Terracotta + struck old price + countdown), UnitChip (UNIT vs WEIGHT · kg), QuantityStepper (+1 UNIT, +0.5 kg WEIGHT), ProductCard (photo 4:3, FR title, AR subtitle, DZD price, badges, pill, stepper/add, heart), Button (4 variants, all states), StockReservationBadge (15-min countdown ring, Terracotta alert on expiry).

THE 14 SCREENS (all must exist, mobile 390, FR + AR)
01 Navbar (desktop layout, already responsive) · 02 Mobile navigation · 03 Home (hero, value strip "Zéro rupture · 58 Wilayas · Producteurs directs", category carousel, Anti-Gaspi du jour, Près de chez vous (Annaba), producer spotlight, seasonal strip, Panier de la semaine) · 04 Listing & search · 05 Product details (gallery + 4 thumbs + zoom, breadcrumb, live stock "Entrepôt Annaba : 48 kg disponibles", tabs Description/Nutrition/Origine/Conservation/Avis, producer card, related) · 06 Smart Alternatives sheet ("Indisponible à Annaba — voici des alternatives", 3 items with reason, price gap, pill, Accept/Decline, "Prévenez-moi du retour en stock"; states default/accepted/all declined) · 07 Cart sheet (lines, promo code, "Vous économisez 1 240 DA" in Terracotta, subtotal, delivery, live reservation notice, unavailable-item alert → Alternatives, loyalty points) · 08 Checkout single page stepper Adresse → Livraison → Paiement (COD) → Confirmation, sticky summary, 15-min reservation badge, CTA "Confirmer la commande · 6 840 DA" · 09 Confirmation (animated green check, zellij-star confetti, #ZDN-4821, "Aujourd'hui, 16:00–18:00") · 10 My Orders & Tracking (tabs En cours/Livrées/Annulées; PENDING→CONFIRMED→PREPARING→READY→OUT_FOR_DELIVERY→DELIVERED; CANCELLED with reason + "Recommander"; driver card with tel: link; live map preview) · 11 Profile & Saved Addresses (CRUD, default badge, wilaya/commune, FR/AR switch, security, loyalty bar "Baraka Zadna") · 12 Notifications grouped by day, unread dot, "Tout marquer comme lu", empty state · 13 Wilaya picker (search FR/AR/code "23" or "عنابة", all 58 wilayas 01 Adrar … 58 El Meniaa, "Utiliser ma position", toast "Disponibilité mise à jour pour Skikda - 21") · 14 Feedback states (Empty Cart, No Results, Product Unavailable with inline Alternatives, Skeletons, error/offline banners, toasts).

EXTRA FEATURES
Favorites + Quick View, smart search (FR/AR autocomplete, recent searches, voice icon via Web Speech API when available), seasonal calendar "De saison à Annaba", producer story cards, one-click Reorder, loyalty points, Ramadan/holiday banner variant (same tokens), reviews with photos + "Achat vérifié", first-visit wilaya onboarding, offline banner.

MOCK DATA (real Algerian content, in MSW)
At least 24 products: Dattes Deglet Nour (Biskra 07), Huile d'olive extra vierge (Béjaïa 06), Miel de jujubier (Djelfa 17), Tomates fraîches (Mostaganem 27), Lben (Blida 09), Figues de Beni Maouche, Couscous artisanal, Harissa, Fromage de chèvre… with titleFr + titleAr, DZD prices, UNIT/WEIGHT, stock states incl. LOW_STOCK and OUT_OF_STOCK, 4 Anti-Gaspi items, 6 producers, all 58 wilayas, 8 orders in every status. Price format: FR "1 250 DA / kg", AR "1 250 ج.د", Western digits.
No Lorem ipsum. Use free image placeholders from local /public assets or generated SVG illustrations (no hot-linked images).

RTL
Language toggle sets <html lang dir>. Use logical Tailwind utilities (ms/me/ps/pe/start/end). Mirror steppers, progress bars, chevrons (rtl:rotate-180), sheets, heritage pattern. IBM Plex Sans Arabic in AR.

WORKFLOW (Planning mode, verify after each phase)
Phase 1 foundations (Vite, Tailwind tokens, fonts, i18n, RTL, providers, MSW) → Phase 2 core components + /dev/components → Phase 3 layouts + HeritageBackground → Phase 4 Home, Listing, PDP → Phase 5 sheets (Alternatives, Cart, Wilaya) → Phase 6 Checkout + Confirmation → Phase 7 Orders, Profile, Notifications → Phase 8 Feedback states, PWA, a11y.
After each phase: run build, run the app in the browser at 390px in FR and AR, take screenshots, fix visual and RTL bugs, then continue. Produce a short walkthrough artifact at the end.

ACCEPTANCE CRITERIA
- npm run dev works with zero console errors; npm run build passes with zero TypeScript errors.
- All 14 screens reachable; prototype flow Home → Listing → PDP → Alternatives → Cart → Checkout → Confirmation → Tracking works end-to-end with mock data.
- Every button, tab, filter, stepper, sheet and card has hover/pressed/focus states and a working handler.
- No color outside the token list. Amber only for LOW_STOCK.
- axe: zero serious/critical violations. Lighthouse mobile accessibility ≥ 95.
- Cart persists on reload; 15-min reservation countdown works and shows expiry alert.
```

## Conseils d'utilisation

- Lancer en **Planning mode** pour que l'agent présente son plan avant de coder.
- Valider chaque phase avant la suivante ; demander les captures d'écran en 390px, FR puis AR.
- Pour corriger : « Fix only the RTL of the Cart sheet, do not touch other files ».
