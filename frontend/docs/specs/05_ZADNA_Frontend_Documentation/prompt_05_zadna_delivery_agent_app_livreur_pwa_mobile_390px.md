# PROMPT 05 — ZADNA Frontend · Delivery Agent App / Livreur (Mobile PWA 390×844px)

> Coller tel quel dans Antigravity (Agent Manager / Planning mode).
> Joindre aussi : `5_Interface_05_Livreur_PWA_Documentation_et_Prompt.md` et le PDF « Phase 2 Interface 05 Delivery Agent App (Livreur, Mobile PWA 390px) Reference ».
> À créer dans le même dépôt que les autres apps, dossier `/driver` (ou `apps/driver`).

```
ROLE
You are a senior React + TypeScript engineer specialized in offline-first, thumb-friendly mobile PWAs. Build the complete frontend of the "ZADNA | زادنا" DELIVERY AGENT APP (Livreur, 390×844px mobile-first PWA) used by internal delivery agents to pick up packed orders at the local wilaya warehouse, deliver them to customers, collect Cash on Delivery (COD), and confirm each delivery with a 4-digit customer code. This is the React part of a MERN stack: use MSW + IndexedDB offline queue now and keep an API layer ready for Express.

SOURCE OF TRUTH
Read first: 5_Interface_05_Livreur_PWA_Documentation_et_Prompt.md and the attached PDF "Phase 2 Interface 05 Delivery Agent App Livreur PWA Reference". The PDF wins on conflict. Create a new app in /driver (or apps/driver). Reuse tokens from /client (or packages/ui). Do not modify other apps.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind CSS, React Router v6, Zustand, TanStack Query (offline persistence), vite-plugin-pwa (Workbox manifest & service worker), Dexie (IndexedDB offline action queue), React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (stroke 1.75, 24px), Leaflet + react-leaflet, date-fns, MSW. On desktop browsers center the app in a 390px phone frame.

DESIGN SYSTEM (STRICT, same as Interfaces 01–04, never add colors or fonts)
Deep Olive #354F32 (headers, primary sticky bottom CTAs, active tab) | Fresh Green #6B8E45 (Online toggle, DELIVERED, completed metrics) | Warm Cream #F7F4E9 (page canvas) | White #FFFFFF (cards, 1px border rgba(53,79,50,0.10), radius 12–16px) | Alert Terracotta #C85A32 (FAILED, issues, wrong code error, destructive) | Amber #D9A21B (READY for pickup, warnings, offline) | Blue-Slate #4A6A82 (OUT_FOR_DELIVERY) | Charcoal #252A24 (text and amounts).
Fonts: Sora 700/600 (headings, amounts 20–28px, order IDs), Inter 400/500 (body, UI), IBM Plex Sans Arabic (AR/RTL).
Scale: H1 26/32, H2 20/28, H3 17/24, Body 16/24, Small 14/20, Caption 12/16. 8pt grid, 16px side margins, single column. Minimum tap target 48px. Primary CTAs 56px high, full width, in the thumb zone + safe-area inset. Lucide icons 1.75px (24px, 20px in pills). WCAG AA everywhere, aim for AAA on amounts and primary CTAs for outdoor sunlight readability. Amounts formatted "6 840 DA" (FR) / "6 840 د.ج" (AR) with tabular figures.

DYNAMIC & ATTRACTIVE UI (lightweight, fast, one-handed)
1. SHADOWS: rest 0 2px 8px rgba(37,42,36,0.06) + border; pressed 0 1px 3px rgba(37,42,36,0.10) scale 0.98; bottom sheets 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08).
2. INTERACTIVE BUTTONS: Primary (Olive, 56px), Secondary (outline), Ghost, Destructive (Terracotta) with default, pressed, disabled, loading, success states. Haptic feedback cues via navigator.vibrate on code success, wrong code, and status change.
3. MICRO-INTERACTIONS (150–200ms ease-out): Online toggle slide; metric count-up; code box fill; wrong-code shake (respect prefers-reduced-motion); Green check success animation; pull-to-refresh; skeleton shimmer.
4. HERITAGE BACKGROUND: subtle monochrome line-art at 4–6% opacity ONLY on login screen and empty states. Never behind amounts, forms or buttons.

THE 12 CORE COMPONENTS (build first, showcase at /dev/components)
1 StatusPill (READY Amber "Prêt à récupérer", OUT_FOR_DELIVERY Blue-Slate, DELIVERED Green, FAILED Terracotta) · 2 OnlineToggle (large "En ligne" / "Hors ligne" switch) · 3 MetricStrip (3 equal tiles) · 4 DeliveryCard (#ZDN-XXXX, status pill, neighborhood, customer, item count, COD amount, chevron) · 5 InfoRow (icon, label, value, copy/navigate) · 6 MiniRouteMap (stylized pickup Olive pin, drop-off Terracotta pin, route line, ETA chip) · 7 StickyBottomActionBar (56px primary CTA + safe-area + secondary "Signaler un problème") · 8 CodeInput (4 boxes 64px + numeric keypad; default/focused/filled/error/success) · 9 CallButton (large phone icon button) · 10 BottomNav (3 tabs: Livraisons + badge, Historique, Profil) · 11 BottomSheet, Toast, ConfirmDialog, OfflineBanner, EmptyState, Skeleton · 12 Buttons.

DOMAIN MODEL & BUSINESS LOGIC (lib/delivery.ts)
- Status flow: READY → OUT_FOR_DELIVERY → DELIVERED, plus FAILED branch from OUT_FOR_DELIVERY.
- "Pick Up & Mark OUT_FOR_DELIVERY": requires confirm checklist ("Colis récupéré · N colis · Étiquette vérifiée"), notifies customer, reveals full phone number.
- "Confirm DELIVERED": requires 4-digit customer code AND "J'ai encaissé le montant" COD checkbox ticked. Correct code triggers SALE_OUT and records COD collected. Wrong code triggers shake + attempts counter (3 attempts → 60s lock with countdown + "Contacter le support").
- "Signaler un problème" → FAILED: mandatory reason (Client injoignable, Adresse introuvable, Client a refusé, Paiement refusé, Autre), optional note/photo, destructive confirm, notifies warehouse for return.
- Going offline with active OUT_FOR_DELIVERY orders requires a warning confirm sheet. Offline actions are queued in IndexedDB and auto-replayed on reconnect.

THE 8 SCREENS + SHARED BOTTOM NAVIGATION (390×844px, FR LTR + AR RTL)
01 DELIVERY AGENT LOGIN: centered ZADNA logo + AR slogan on Warm Cream, phone/email, password (show/hide), 56px "Se connecter", "Mot de passe oublié ?", FR|AR toggle top corner. NO self sign-up ("Compte créé par ZADNA. Contactez votre responsable.").
02 DELIVERY DASHBOARD HEADER & ROUTE SUMMARY: rounded bottom Olive header ("Bonjour, Karim", date, "Annaba 23" chip), large Online/Active toggle (Green pulsing dot). 3-metric strip: Assigned, Completed (Green), Cash/COD to Collect (most prominent, Sora). Next delivery shortcut card with "Commencer".
03 ASSIGNED DELIVERIES LIST: header "Mes livraisons" + filter chips (Toutes · Prêtes · En route). Tappable DeliveryCards (OUT_FOR_DELIVERY first, then READY by window), late chip Amber/Terracotta, pull-to-refresh, offline cached banner.
04 DELIVERY DETAILS: back chevron, order ID, status pill, MiniRouteMap + "Ouvrir dans Maps", Pickup card (Entrepôt Annaba 23, copy/navigate), Drop-off card (address, floor/door notes), collapsible Order Items (substitution note), COD Payment card, sticky bottom action bar.
05 CUSTOMER CONTACT CARD: name, phone (masked until OUT_FOR_DELIVERY), delivery notes, full-width 56px "Appeler le client" (Olive), secondary "Envoyer un SMS" prefilled, post-call "Pas de réponse ?" prompt.
06 DELIVERY STATUS & CONFIRMATION: Stage 1 (READY) "Pick Up & Mark OUT_FOR_DELIVERY" confirm sheet. Stage 2 (OUT_FOR_DELIVERY) "Confirm DELIVERED" → 4-digit CodeInput modal + numeric keypad + COD checkbox + wrong-code shake / 3-attempt 60s lock + success screen ("Livraison confirmée · SALE_OUT"). Secondary "Signaler un problème" → FAILED sheet.
07 DELIVERY HISTORY: date selector, filter (Toutes · Livrées · Échouées), prominent daily cash reconciliation card ("Total encaissé aujourd'hui : 41 200 DA", Concordant Green / Écart Terracotta), chronological log, read-only detail sheet.
08 AGENT PROFILE & VEHICLE: identity card (Karim Benyoucef, LIV-0147, zone Annaba 23), vehicle card (Scooter, 12345 118 23, assurance/contrôle expiring Amber chip), SLA performance ring chart, FR|AR toggle, notifications toggle, logout confirm, AR slogan + version.
09 SHARED BOTTOM NAVIGATION: 3 tabs (Livraisons + Terracotta count badge, Historique, Profil), 64px + safe-area. Hidden on Login, Details and confirmation sheets. Reversed in RTL.

BILINGUAL / RTL
Toggle sets <html lang dir>. In AR: bottom nav order reversed, back chevrons mirrored, IBM Plex Sans Arabic, amounts "6 840 د.ج". Western digits. Order IDs (#ZDN-XXXX), plates, LIV-0147, phone numbers, and the 4-digit code boxes stay LTR via <Ltr>.

MOCK DATA (real Algerian content, in MSW)
Agent: Karim Benyoucef, LIV-0147, Scooter, plate 12345 118 23, zone Annaba 23 (Annaba, El Bouni, Sidi Amar). Today: Assigned 5, Completed 2, COD to collect 18 460 DA. Deliveries: #ZDN-4821 OUT_FOR_DELIVERY (Annaba · Seybouse, Amine B., 6 articles, 6 840 DA, 16:00–18:00), #ZDN-4825 READY (El Bouni · Les Lauriers, Nadia K., 3 articles, 2 950 DA, 15:00–17:00), #ZDN-4830 READY (Sidi Amar · Cité des 500 Logements, Yacine M., 9 articles, 8 670 DA, 17:00–19:00). Pickup: Entrepôt Annaba 23, Zone industrielle Pont Bouchet. Notes: "Sonner deux fois, 3e étage, porte gauche". History: 11:20 #ZDN-4798 DELIVERED 3 400 DA; 12:05 #ZDN-4803 DELIVERED 5 120 DA; 13:10 #ZDN-4809 FAILED (client injoignable); total 41 200 DA.

WORKFLOW (Planning mode; build, check console, test at 390×844 FR & AR + offline mode, screenshots, fix)
P1 Vite PWA shell (manifest, Workbox, Dexie queue, tokens, i18n/RTL, MSW) → P2 12 components + /dev/components → P3 Login + Dashboard + BottomNav → P4 Deliveries list + Details + Contact → P5 Status & Confirmation (4-digit code, lock, FAILED branch) → P6 History + cash reconciliation + Profile → P7 Offline sync banner, PWA install prompt, a11y polish. End with a walkthrough artifact.

ACCEPTANCE CRITERIA
- npm run dev runs with zero console errors; npm run build passes with zero TypeScript errors; PWA installable.
- Full flow works: Login → Dashboard (go Online) → Deliveries list → Details (READY) → Pick Up & Mark OUT_FOR_DELIVERY → Call Customer → Confirm DELIVERED (4-digit code + wrong-code lock path) → Success → History cash reconciliation, plus FAILED branch.
- Offline actions queue in IndexedDB with Amber banner.
- All tap targets ≥ 48px, primary CTAs 56px in thumb zone; AAA contrast on amounts/CTAs; AR mode fully mirrored.
```

## Conseils d'utilisation

- Lancer dans le même workspace que `/client`, `/supplier`, `/rdc` et `/warehouse`, sans modifier ces dossiers.
- Tester en mode **390×844px** et en mode **Offline** dans Chrome DevTools à chaque phase.