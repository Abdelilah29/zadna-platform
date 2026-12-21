# Interface 05 — Delivery Agent App (Livreur, PWA mobile 390×844) · Documentation + Prompt Antigravity

> Source : *Phase 2 — Interface 05 — Delivery Agent App Reference*. À lire avec `07_ZADNA_Architecture_Partagee_6_Interfaces.md`.

---

## 1. Rôle

Application mobile **PWA** (390×844px) pour la flotte interne de livreurs ZADNA : récupérer les colis préparés à l'entrepôt local, livrer, encaisser en espèces (**COD**) et confirmer par un **code à 4 chiffres** remis par le client. Conçue pour **une main**, en **extérieur** (plein soleil) et sous **faible réseau**.

## 2. Design et ergonomie

| Élément | Valeur |
|---|---|
| Marges | 16px, une seule colonne, grille 8pt |
| Cible tactile | ≥ 48px ; CTAs principaux 56px pleine largeur en zone du pouce + safe-area |
| Icônes | Lucide 1.75px, 24px |
| Typo | Sora 700/600 (titres, montants 20–28px, IDs) · Inter 400/500 · IBM Plex Sans Arabic |
| Contraste | AA partout, **AAA** sur montants et CTAs |
| Couleurs | Olive `#354F32` (en-têtes, CTA collants, onglet actif) · Green `#6B8E45` (toggle En ligne, DELIVERED) · Amber `#D9A21B` (READY, avertissements, hors-ligne) · **Blue-Slate `#4A6A82`** (OUT_FOR_DELIVERY) · Terracotta `#C85A32` (FAILED, problèmes, erreur code) · Cream `#F7F4E9` · White · Charcoal `#252A24` |

## 3. Flux et effets métier

`READY → OUT_FOR_DELIVERY → DELIVERED` (+ `FAILED` depuis OUT_FOR_DELIVERY).
- **Pick Up** : notifie le client sur la boutique (Interface 01).
- **Confirm DELIVERED** (code 4 chiffres) : déclenche `SALE_OUT` et enregistre le COD encaissé.
- **Signaler un problème** : motif obligatoire, notifie l'entrepôt pour gérer le retour (`RELEASE`).
- Code erroné : secousse, **3 essais puis verrou 60 s**.

## 4. Les 8 écrans + navigation basse

| # | Écran | Points clés |
|---|---|---|
| 01 | Login | Logo + slogan AR sur crème, téléphone/email, mot de passe, CTA 56px, mot de passe oublié, FR\|AR. **Pas d'auto-inscription** (compte créé par ZADNA). États : erreur, chargement, compte désactivé, hors-ligne |
| 02 | Dashboard | En-tête Olive arrondi : « Bonjour, Karim », date, zone Annaba 23, **grand toggle En ligne** (confirmation avant passage hors-ligne). Bandeau 3 métriques : Assignées, Livrées, **COD à encaisser** (le plus visible). Raccourci prochaine livraison |
| 03 | Liste des livraisons | Filtres Toutes · Prêtes · En route. Cartes `#ZDN-4821` : statut, commune, client, articles, COD, créneau (Amber si proche, Terracotta si retard). Tri : OUT_FOR_DELIVERY d'abord. Pull-to-refresh |
| 04 | Détails | Mini-carte + « Ouvrir dans Maps », carte Retrait (Entrepôt Annaba 23), carte Dépôt (adresse, étage, notes), articles dépliables (mention substitution), carte Paiement COD, barre d'action collante |
| 05 | Contact client | Nom, téléphone **masqué avant prise en charge**, instructions. **Appeler** (56px) + **SMS pré-rempli**. Invite « Pas de réponse ? » après appel |
| 06 | Statut & confirmation | Étape 1 READY : « Pick Up & Mark OUT_FOR_DELIVERY » + checklist. Étape 2 : « Confirm DELIVERED » → modale code 4 chiffres + case « J'ai encaissé le montant ». Erreur : secousse, 3 essais, verrou 60 s. « Signaler un problème » → FAILED |
| 07 | Historique | Sélecteur de date, filtre Toutes · Livrées · Échouées, **carte réconciliation caisse** (Total encaissé 41 200 DA, Concordant ou écart Terracotta), journal chronologique |
| 08 | Profil & véhicule | LIV-0147, communes (Annaba/El Bouni/Sidi Amar), véhicule + plaque `12345 118 23`, assurance/contrôle, SLA (ponctualité, délai moyen), langue, notifications, déconnexion, version |
| 09 | Navigation basse (partagée) | 3 onglets 64px + safe-area : Livraisons (badge Terracotta), Historique, Profil. Masquée sur Login, Détails et modales. Ordre inversé en RTL |

## 5. Les 12 composants

StatusPill (READY, OUT_FOR_DELIVERY, DELIVERED, FAILED) · OnlineToggle · MetricStrip (3 tuiles) · DeliveryCard · InfoRow (copier/naviguer) · MiniRouteMap (épingle Olive retrait, Terracotta dépôt, ETA) · StickyBottomActionBar (CTA 56px + lien Signaler) · CodeInput (4 cases 64px + pavé numérique) · CallButton · BottomNav · BottomSheet/OfflineBanner/Skeleton · Buttons.

## 6. Données

Karim Benyoucef (**LIV-0147**, Scooter, `12345 118 23`, Annaba 23). Jour : 5 assignées, 2 livrées, 18 460 DA COD restant.
Livraisons : #ZDN-4821 (OUT_FOR_DELIVERY, Seybouse, 6 840 DA) · #ZDN-4825 (READY, El Bouni, 2 950 DA) · #ZDN-4830 (READY, Sidi Amar, 8 670 DA).
Historique : 11:20 #ZDN-4798 DELIVERED (3 400 DA) · 12:05 #ZDN-4803 DELIVERED (5 120 DA) · 13:10 #ZDN-4809 FAILED (client injoignable) · total caisse 41 200 DA.

## 7. Nouvelles UI proposées (ajouts)

1. **File d'envoi hors-ligne** (IndexedDB + Background Sync) avec indicateur « 2 actions en attente ».
2. **Glisser pour confirmer** la prise en charge (évite les faux appuis).
3. **Mode plein soleil** : contraste maximal, polices plus grandes sur montants.
4. **Calculateur de monnaie** : billets reçus → monnaie à rendre (100, 200, 500, 1000, 2000 DA).
5. **Itinéraire suggéré** : ordre des livraisons par proximité.
6. **Deep links** Google Maps/Waze, copie d'adresse en un tap, partage de position par WhatsApp.
7. **Retour haptique** (vibration) sur succès/erreur de code.
8. **Anneau d'objectif du jour** (livraisons, ponctualité).
9. **Notifications push** d'une nouvelle assignation (avec permission).
10. **Photo de preuve** optionnelle à la remise ou à l'échec.
11. **Carte « Installer l'application »** et bannière hors-ligne Amber.

---

## 8. PROMPT ANTIGRAVITY

```
ROLE
You are a senior React + TypeScript engineer specialized in offline-first mobile PWAs. Build the frontend of the "ZADNA | زادنا" DELIVERY AGENT APP (Livreur), a PWA at 390×844px, in apps/driver of the existing monorepo. It is the React part of a MERN stack: use the shared mock API (packages/mock-api) and shared packages (tokens, ui, domain, i18n). Do not modify other apps.

SOURCE OF TRUTH
The attached PDF "Phase 2 Interface 05 Delivery Agent App Livreur PWA Reference" (wins on conflict), 07_ZADNA_Architecture_Partagee_6_Interfaces.md, and this file.

TECH STACK (do not substitute)
Vite + React 18 + TypeScript, Tailwind (tokens preset), React Router v6, Zustand, TanStack Query (offline persistence), vite-plugin-pwa (Workbox), Dexie (IndexedDB queue), React Hook Form + Zod, i18next (FR + AR), Framer Motion, lucide-react (1.75px, 24px), Leaflet + react-leaflet, date-fns, MSW. Mobile-first single column; on desktop browsers center the app in a 390px phone frame.

DESIGN SYSTEM (STRICT, never add colors or fonts)
Deep Olive #354F32 (headers, sticky bottom CTAs, active tab) | Fresh Green #6B8E45 (Online toggle, DELIVERED, completed metrics) | Warm Cream #F7F4E9 | White #FFFFFF (1px border rgba(53,79,50,0.10), radius 12–16px) | Terracotta #C85A32 (FAILED, problems, wrong code, destructive) | Amber #D9A21B (READY, warnings, offline) | Blue-Slate #4A6A82 (OUT_FOR_DELIVERY) | Charcoal #252A24.
Fonts: Sora 700/600 (titles, amounts 20–28px, IDs), Inter 400/500, IBM Plex Sans Arabic. 8pt grid, 16px margins, tap targets ≥ 48px, primary CTAs 56px full width in the thumb zone with safe-area padding, Lucide 1.75px 24px. AAA contrast on amounts and CTAs (verify), AA elsewhere. Status never by color alone (icon + text). Tabular amounts: "6 840 DA" / "6 840 ج.د".

DYNAMIC & ATTRACTIVE UI (inside the design system, light and fast)
- Card shadows: rest 0 2px 8px rgba(37,42,36,0.06) + border; pressed 0 1px 3px rgba(37,42,36,0.10) with scale 0.98; bottom sheets 0 16px 48px rgba(37,42,36,0.18); sticky bars 0 4px 16px rgba(37,42,36,0.08).
- Buttons with default, pressed, focus, disabled, loading, success states; tap ripple; haptic feedback via navigator.vibrate where supported.
- Micro-interactions 200ms ease-out: online toggle slide + color change, metric count-up, swipe-to-confirm pickup, code boxes fill animation, wrong-code shake, success check with zellij-star confetti, pull-to-refresh, skeleton shimmer cream→white. prefers-reduced-motion fallback.
- HeritageBackground: very subtle black line-art (zellij, fennec, olive branch) at 4–6% ONLY on the login screen and empty states. Never behind amounts, forms or buttons.
- "Sun mode" toggle in Profile: maximum contrast, larger amounts.

THE 8 SCREENS + SHARED NAV (full detail in section 4)
01 Login (no self sign-up; error, loading, disabled account, offline states) · 02 Dashboard Header & Route Summary (big Online toggle with confirmation when going offline; metrics Assigned / Completed / COD to collect, COD most prominent) · 03 Assigned Deliveries List (filters, pull-to-refresh, OUT_FOR_DELIVERY first, Amber near slot, Terracotta late) · 04 Delivery Details (mini route map, Open in Maps, pickup card, drop-off card, collapsible items with substitution notes, COD card, sticky action bar) · 05 Customer Contact Card (phone masked until pickup, 56px Call + pre-filled SMS, "No answer?" prompt) · 06 Delivery Status & Confirmation (stage 1 Pick Up & Mark OUT_FOR_DELIVERY + checklist; stage 2 Confirm DELIVERED with 4-digit code modal + "I collected the amount" checkbox; wrong code shake, 3 attempts then 60s lock; Report a problem → mandatory reason → FAILED) · 07 Delivery History (date picker, filter All/Delivered/Failed, daily cash reconciliation card 41 200 DA Matching or mismatch in Terracotta, chronological log, read-only detail) · 08 Agent Profile & Vehicle (LIV-0147, communes, vehicle, plate, insurance/inspection, SLA rings, language, notifications, logout, version, slogan) · 09 Bottom Navigation (Deliveries with Terracotta badge, History, Profile; 64px + safe-area; hidden on Login, Details and confirmation modals; reversed in RTL).

12 CORE COMPONENTS (build and showcase at /dev/components)
StatusPill, OnlineToggle, MetricStrip, DeliveryCard, InfoRow (copy/navigate), MiniRouteMap, StickyBottomActionBar, CodeInput (4 boxes 64px + numeric keypad), CallButton, BottomNav, BottomSheet/OfflineBanner/Skeleton, Buttons.

DOMAIN LOGIC (use packages/domain and the shared mock store)
- Delivery flow: READY → OUT_FOR_DELIVERY → DELIVERED, plus FAILED from OUT_FOR_DELIVERY only.
- Pick Up: requires the checklist, sets OUT_FOR_DELIVERY, notifies the customer (visible in apps/storefront tracking), reveals the full customer phone number.
- Confirm DELIVERED: 4-digit code (mock code per order, shown in the dev panel /dev/sim and in the storefront order detail). Correct code + "I collected the amount" checked → writes SALE_OUT and the COD amount, status DELIVERED. Wrong code → shake, counter 3 attempts, then a 60-second lock with countdown.
- Report a problem: mandatory reason (client unreachable, wrong address, refused, other), sets FAILED, writes RELEASE, notifies the warehouse for the return.
- Going offline while having OUT_FOR_DELIVERY deliveries must warn the agent. Offline mode: actions are queued in IndexedDB and replayed automatically on reconnect; show an Amber banner with the pending count; the app shell and last list are served from cache.
- Cash reconciliation: total collected from DELIVERED orders vs expected; mismatch highlighted in Terracotta.

NEW FEATURES TO BUILD
Offline action queue with Background Sync, swipe-to-confirm pickup, Sun mode, change calculator (bills 100/200/500/1000/2000 DA → change to give), suggested route order by proximity, Google Maps/Waze deep links, address copy and WhatsApp location share, haptics, daily goal ring, push notification opt-in for new assignments, optional proof photo, "Install the app" card + offline banner.

BILINGUAL / RTL
Language toggle sets <html lang dir>. In AR: bottom nav order reversed, chevrons mirrored, bottom sheets and swipe direction mirrored. IBM Plex Sans Arabic. Latin values (#ZDN-XXXX, plates, LIV-0147, the 4-digit code) forced LTR with <Ltr>. Western digits.

MOCK DATA (real Algerian content, shared mock-api)
Karim Benyoucef (LIV-0147, Scooter, plate 12345 118 23, zone Annaba 23, communes Annaba / El Bouni / Sidi Amar). Day summary: 5 assigned, 2 delivered, 18 460 DA COD remaining. #ZDN-4821 OUT_FOR_DELIVERY, Seybouse, 6 840 DA; #ZDN-4825 READY, El Bouni, 2 950 DA; #ZDN-4830 READY, Sidi Amar, 8 670 DA. History: 11:20 #ZDN-4798 DELIVERED 3 400 DA; 12:05 #ZDN-4803 DELIVERED 5 120 DA; 13:10 #ZDN-4809 FAILED (client unreachable); total cash 41 200 DA. No Lorem ipsum.

WORKFLOW (Planning mode; after each phase build, check console, test at 390×844 in FR and AR, then in Chrome DevTools offline mode, screenshots, fix)
P1 PWA shell (manifest, service worker, Dexie queue, providers, shared packages) → P2 components + /dev/components → P3 Login + Dashboard + Bottom nav → P4 Deliveries list + Details + Contact → P5 Status & Confirmation (code input, lock, FAILED flow) → P6 History + cash reconciliation + Profile → P7 Offline queue, Sun mode, extra features, a11y, polish. End with a walkthrough artifact.

ACCEPTANCE CRITERIA
- Zero TypeScript and console errors; build passes; app installable (Lighthouse PWA checks pass).
- Prototype flow: Login → Dashboard (go Online) → Deliveries list → Details (READY) → Pick Up & Mark OUT_FOR_DELIVERY → Call Customer → Confirm DELIVERED (4-digit code + wrong-code path with lock) → Success → History cash reconciliation, plus the FAILED branch.
- Works offline: actions queued and replayed; Amber offline banner shown.
- All tap targets ≥ 48px, primary CTAs 56px, safe-area respected; AAA contrast on amounts and CTAs.
- Only token colors. FR and AR complete; axe zero serious/critical.
```
