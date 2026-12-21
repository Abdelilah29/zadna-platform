# PROMPT 03 — ZADNA Frontend · Version Desktop (1440px)

> À exécuter **après** le prompt 02 (même projet `/client`). Il adapte et enrichit l'interface pour desktop.
> Joindre aussi : `01_ZADNA_Frontend_Documentation.md` et le PDF de référence UI.

```
ROLE
You are a senior React + TypeScript engineer and UI motion specialist. The mobile app of "ZADNA | زادنا" already exists in /client (Vite + React + TS + Tailwind + Zustand + TanStack Query + i18next + Framer Motion + MSW). Now build the DESKTOP experience (1440px viewport, 12-column grid, 1280px max content width, 24px gutters) on the SAME codebase using responsive breakpoints (lg ≥ 1024px, xl ≥ 1280px). Do not duplicate pages: adapt layouts and add desktop-only components.

SOURCE OF TRUTH
01_ZADNA_Frontend_Documentation.md and the attached PDF "Phase 2 Interface 01 Customer Storefront UI Reference". The PDF wins on conflict.

DESIGN SYSTEM (STRICT, never add colors or fonts)
Deep Olive #354F32 | Fresh Green #6B8E45 | Warm Cream #F7F4E9 | White #FFFFFF (1px border rgba(53,79,50,0.10)) | Earth Brown #A4774E | Terracotta #C85A32 | Charcoal #252A24 | Amber #D9A21B (LOW_STOCK only).
Sora 700/600, Inter 400/500, IBM Plex Sans Arabic. H1 40/48, H2 28/36, H3 20/28, Body 16/24, Small 14/20, Caption 12/16. 8pt grid, card radius 12–16px, button radius 12px, Lucide 1.75px, WCAG AA, status never by color alone, focus ring 2px Olive.

DESKTOP LAYOUT RULES PER SCREEN
01 STICKY TOP NAVBAR: logo ZADNA | زادنا, Wilaya pill (📍 Annaba - 23, Olive outline, opens modal 13), centered global search with FR/AR autocomplete + recent searches + voice icon, FR|AR toggle, notification bell with unread dot, live cart with item count + total on hover mini-preview, profile dropdown (Mes commandes, Adresses, Notifications, Déconnexion). Second row: category sub-navigation with active link in Olive. Scroll behavior: shrinks (height 80 → 64px) with shadow 0 4px 16px rgba(37,42,36,0.08).
03 HOME: full-width olive gradient hero (two columns: AR slogan «بلادنا غنية بخيراتها، وزادنا يجمعها ليك» large + FR subtitle + CTAs "Commander maintenant" / "Découvrir les producteurs" | layered product photography with soft parallax 8–12px). Value strip (Zéro rupture · 58 Wilayas · Producteurs directs). Category carousel with arrows. Anti-Gaspi du jour with countdown + remaining stock bar. "Près de chez vous (Annaba)" grid of 4. Producer spotlight (2-column story card). Seasonal strip. "Panier de la semaine" subscription banner.
04 LISTING: left sticky filter sidebar (3 cols: Catégorie, Wilaya d'origine, Disponibilité, Prix range slider, Anti-Gaspi toggle, Unité) + 4-column product grid (9 cols), sort dropdown, active filter chips, result count, pagination or infinite scroll, Quick View modal on card hover.
05 PDP: two-column layout. Left: gallery with main image + 4 thumbnails + hover zoom lens. Right: FR/AR title, Origin badge, price in Sora, live stock "Entrepôt Annaba : 48 kg disponibles", unit chip, stepper, primary CTA, favorite + share. Below: tabs (Description, Nutrition, Origine, Conservation, Avis with photo reviews + "Achat vérifié"), producer card, related products carousel. Sticky add-to-cart bar appears after scrolling past the main CTA.
06 ALTERNATIVES DRAWER: 440px wide, slides from the right (from the LEFT in RTL), overlay with shadow 0 16px 48px rgba(37,42,36,0.18). Header "Indisponible à Annaba — voici des alternatives", 3 similar available items with reason, price gap, availability pill, Accept/Decline, "Prévenez-moi du retour en stock". States: default, accepted, all declined.
07 CART SLIDE-OVER: 420px drawer. Lines with thumbnail, FR/AR name, stepper, DZD total; promo code; "Vous économisez 1 240 DA" in Terracotta; subtotal; delivery; live reservation notice; unavailable-item alert linking to Alternatives; loyalty points earned.
08 CHECKOUT: single page, horizontal stepper (Adresse → Livraison → Paiement → Confirmation), left 8 cols forms, right 4 cols sticky order summary with Stock Reservation Badge (15-min ring), COD option, CTA "Confirmer la commande · 6 840 DA", loyalty points preview.
09 CONFIRMATION: centered card, animated green check + zellij-star confetti, #ZDN-4821, "Aujourd'hui, 16:00–18:00", summary, CTAs "Suivre ma commande" / "Retour aux courses", heritage background.
10 ORDERS & TRACKING: tabs (En cours / Livrées / Annulées); HORIZONTAL stepper PENDING → CONFIRMED → PREPARING → READY → OUT_FOR_DELIVERY → DELIVERED (+ CANCELLED with reason and "Recommander"); two-column detail: live map (Leaflet + OpenStreetMap) with ETA, driver card with one-click call.
11 PROFILE: left sidebar menu + content area (personal info, saved addresses grid with default badge and add/edit/delete, language FR/AR, security, loyalty bar "Baraka Zadna").
12 NOTIFICATIONS: centered 720px feed grouped by day, unread dot, "Tout marquer comme lu", hover actions, empty state.
13 WILAYA PICKER: centered modal 720px, search FR/AR/code, 58 wilayas in a 3-column grid, active in Olive, "Utiliser ma position", confirmation toast "Disponibilité mise à jour pour Skikda - 21".
14 FEEDBACK STATES: Empty Cart, No Results, Product Unavailable (greyed + inline Alternatives), Skeletons (cream→white shimmer), error/offline banners, toasts (top-end corner on desktop).
Footer: 4 columns (Zadna, Catégories, Producteurs, Aide), zellij divider, heritage motif, language switch, WhatsApp link.

DYNAMIC & ATTRACTIVE UI (desktop-specific enhancements)
1. HERITAGE BACKGROUND: <HeritageBackground/> with BLACK monochrome line-art at 4–8% opacity (zellij tessellation main pattern, fennec fox, couscous bowl, tajine, dates and olive branches, mint tea set, khobz, Amazigh symbols, Kabyle pottery, [placeholder: gandoura / Casbah / Tassili]) in hero, category strip, empty states, drawer headers, confirmation, footer, and a fixed low-opacity corner motif. Soft parallax on hero only. Never behind dense text, prices, forms, buttons. Mirrored in RTL.
2. CARD SHADOWS & HOVER: rest 0 2px 8px rgba(37,42,36,0.06) + border rgba(53,79,50,0.10); hover 0 10px 24px rgba(37,42,36,0.12) + translateY(-3px) + border rgba(53,79,50,0.25); pressed 0 1px 3px rgba(37,42,36,0.10); apply to product, producer, category, order, address, notification and summary cards. Product image zooms 1.04 on hover; Quick View button fades in.
3. BUTTONS: Primary, Secondary, Ghost, Destructive with default, hover (lift 1px + darken + shadow), pressed (scale 0.98), focus ring, disabled, loading, success states.
4. MICRO-INTERACTIONS: add-to-cart thumbnail flies to the navbar cart icon + badge bounce + toast; heart pop; number roll on stepper; availability pill pulse when live; magnetic hover on hero CTAs (subtle, max 6px); scroll-reveal fade-up 200ms ease-out on sections; drawers slide 200ms ease-out; skeleton shimmer. Full prefers-reduced-motion fallback (fades only).
5. Keyboard: visible focus everywhere, Esc closes drawers/modals, focus trap, "/" focuses search.

EXTRA FEATURES (desktop UX)
Favorites page/drawer, Quick View modal, mini-cart hover preview, search autocomplete dropdown with product thumbnails, seasonal calendar, producer story cards, one-click Reorder, live tracking map, loyalty points, Ramadan/holiday banner variant, first-visit wilaya onboarding modal, floating WhatsApp button (bottom-end).

RTL
Full mirroring in AR: navbar order, filter sidebar to the right, steppers, progress bars, chevrons (rtl:rotate-180), drawers from the left, heritage pattern, WhatsApp FAB bottom-left. Use logical Tailwind utilities only (ms/me/ps/pe/start/end). IBM Plex Sans Arabic; price "1 250 ج.د".

WORKFLOW (Planning mode; verify after each phase with browser screenshots at 1440px in FR and AR)
Phase 1 DesktopNavbar + footer + layout shell → Phase 2 Home → Phase 3 Listing + Quick View → Phase 4 PDP → Phase 5 drawers/modals (Alternatives, Cart, Wilaya) → Phase 6 Checkout + Confirmation → Phase 7 Orders + Map, Profile, Notifications → Phase 8 Feedback states, hover/animation polish, a11y, cross-breakpoint regression (390, 768, 1024, 1440, 1920).
After each phase: run build, check console, capture screenshots, fix issues, continue. Finish with a walkthrough artifact (screenshots of all 14 screens in FR and AR).

ACCEPTANCE CRITERIA
- All 14 screens pixel-consistent with the PDF at 1440px, FR and AR; no horizontal scroll at any breakpoint 390 → 1920.
- Mobile layouts from prompt 02 remain unbroken (regression check at 390px).
- Every button, tab, filter, stepper, drawer, modal and card has hover/pressed/focus states and working handlers.
- Only token colors are used; Amber only for LOW_STOCK.
- axe: zero serious/critical violations; Lighthouse desktop accessibility ≥ 95, performance ≥ 85.
- Prototype flow Home → Listing → PDP → Alternatives → Cart → Checkout → Confirmation → Tracking works end-to-end.
```

## Conseils d'utilisation

- Exécuter ce prompt dans le **même workspace** que le prompt 02, pas dans un nouveau projet.
- Si l'agent dérive : « Re-read the PDF, list the differences with the current screen 05, then fix only those ».
- Quand le backend Express/Mongo sera prêt, demander : « Replace MSW handlers with real calls using VITE_API_URL, following section 10 of the documentation ».
