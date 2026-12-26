# Becha-Kena — Frontend Build Prompt Playbook (Next.js User App + Admin Portal)

> **Companion to:** [prompt.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Docs/prompt.md) (backend playbook, already built in `backend/`).
>
> **Source of Truth:** [PRD.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Docs/PRD.md), [api-spec.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Docs/api-spec.md), [agent.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/agent.md), the **real backend code in `backend/src/presentation/routes/*.ts`**, and the UI reference image [ui-reference.jpg](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Docs/design/ui-reference.jpg).
>
> **Execution Order:** Run these prompts **strictly in order** (Phase F0 → Phase F12). Verify each prompt's **Acceptance Criteria** before moving on, and commit after every phase.

---

## How to Use This Playbook

1. **Start every new AI coding session** with the **Master Frontend Context Prompt** below, and attach `Docs/design/ui-reference.jpg` whenever a prompt builds UI.
2. **Run one prompt at a time.** Keep `backend/` running (`npm run dev` on `http://localhost:4000`) while building, so every screen is tested against the real API, not mock data.
3. **The backend is the contract.** If a screen needs data the backend does not return, stop and add it in Phase F0 (or ask) — never invent endpoints or fields in the frontend.
4. **The image is a visual style guide, not a feature list.** The reference shows a generic shop ("DealKart") with a cart, checkout, coupons, memberships, and star ratings. Becha-Kena has **none** of these. Reuse the look (colors, layout rhythm, cards, bands, badges), and map each section to a real Becha-Kena feature as described in **Phase F1.2**.

---

## Master Frontend Context Prompt (Paste at the start of every frontend session)

```text
You are building the FRONTEND for **Becha-Kena**, a verified-only P2P electronics classifieds marketplace in Bangladesh (Smartphones, Laptops, Electronics).
The backend is ALREADY BUILT in `backend/` (Express.js + TypeScript, REST under `/api/v1`, Socket.IO namespace `/v1`). Do NOT modify backend business logic unless a prompt explicitly says so.

Apps to build:
1. `frontend/web/`   — Next.js 15 App Router user app (bechakena.com, dev: http://localhost:3000)
2. `frontend/admin/` — Next.js 15 App Router admin portal (admin.bechakena.com, dev: http://localhost:3001), fully separate app and cookies.

Tech stack (both apps):
- Next.js 15 (App Router, TypeScript strict), React 19, Tailwind CSS v4 (`@tailwindcss/postcss`)
- `@tanstack/react-query` (client data fetching/caching), `react-hook-form` + `zod` (forms), `lucide-react` (icons), `socket.io-client` (web chat only), `clsx` + `tailwind-merge`
- Fonts via `next/font`: "Plus Jakarta Sans" (UI/headings) + "Hind Siliguri" (Bangla text fallback)

Non-negotiable product rules:
1. **No buyer-to-seller payments, no cart, no checkout, no escrow, no shipping.** Buyers and sellers chat and meet offline. The ONLY payment in the app is the SELLER flat-fee invoice after an item is marked sold (SSLCommerz / bKash).
2. **Verified-only:** Browsing is public. Posting ads, starting chats, and sending messages require NID verification (Porichoy e-KYC; unclear results fall back to manual admin review).
3. **Categories are exactly:** `SMARTPHONES`, `LAPTOPS`, `ELECTRONICS`. **Conditions:** `BRAND_NEW`, `LIKE_NEW`, `GOOD`, `FAIR`. Currency is BDT, shown as `৳` with `toLocaleString('en-BD')`.
4. **Max 5 active listings per seller**, 2–6 photos per listing (JPEG/PNG/WebP, ≤5 MB each), 30-day listing expiry, 24-hour undo after "Mark as Sold".
5. **No ratings/reviews, no coupons, no memberships, no price-discount percentages** — these exist in the reference image but NOT in Becha-Kena.

Non-negotiable technical rules:
1. **All API calls go through ONE client** (`frontend/web/src/lib/apiClient.ts`, `frontend/admin/src/lib/adminApi.ts`) that sends `credentials: 'include'`, `X-Request-Id`, `X-App-Version: 1.0.0`, `X-Device-Fingerprint` (web), `X-CSRF-Token` on POST/PATCH/DELETE, and a fresh `Idempotency-Key` (UUID) on mutating requests.
2. **Auth uses HttpOnly cookies** (`bk_session`, `bk_refresh`, `bk_admin_session`). The frontend can NEVER read tokens. Determine "who am I" by calling `GET /api/v1/account/me` (web) — 401 means logged out.
3. **File uploads go DIRECTLY from the browser to the Express API** (`multipart/form-data`). NEVER proxy uploads through Next.js route handlers or server actions.
4. **Error envelope:** every API error is `{ error: { code, message, details?, requestId, retryable } }`. Map `code` to UI: `UNAUTHORIZED`/`SESSION_REVOKED` → login, `KYC_REQUIRED` → KYC prompt, `USER_SUSPENDED`/`USER_BANNED` → restricted banner, `UNSUPPORTED_APP_VERSION` (426) → "please refresh" banner, `RATE_LIMIT_EXCEEDED` (429) → retry countdown, `VALIDATION_ERROR` → field errors from `details`.
5. **Public pages (home, search, listing detail) are Server Components** fetching the API with `cache: 'no-store'` (or short `revalidate`) for SEO. Authenticated pages are Client Components using React Query.
6. Never show raw NID numbers, phone numbers of other users, or internal IDs in the UI.
7. Accessibility: semantic HTML, labelled inputs, visible focus rings, color contrast AA, keyboard-navigable menus and modals.
```

---

## Design System (Extracted from `Docs/design/ui-reference.jpg`)

| Token | Value | Usage in reference |
|---|---|---|
| `--color-brand-950` | `#140B33` | Top header bar, footer, dark "Limited Drops" band |
| `--color-brand-700` | `#4C1D95` | Daily-deals band background, primary buttons, card CTA buttons |
| `--color-brand-600` | `#5B21B6` | Hover / gradients on purple bands |
| `--color-brand-100` | `#EDE9FE` | Light purple tiles, chip backgrounds |
| `--color-accent-400` | `#C6F432` | Neon-lime highlight behind hero text, "View All" pills, header CTA outline, Bundle banner |
| `--color-accent-500` | `#A3D80F` | Lime hover |
| `--color-cream-50` | `#FBF8EF` | Page background (warm off-white) |
| `--color-danger-500` | `#EF4444` | Red corner badges (repurposed for condition/urgent tags) |
| `--color-warning-400` | `#FACC15` | Yellow accents (repurposed for "Negotiable" / safety icons) |
| `--color-ink-900` | `#111827` | Headings |
| `--color-ink-500` | `#6B7280` | Secondary text |

**Visual rules observed in the reference:**
- **Radius:** cards `rounded-2xl`, buttons `rounded-full` (pill CTAs) or `rounded-lg` (in-card buttons), category tiles `rounded-xl`.
- **Layout rhythm:** alternating full-width **bands** — light cream section → saturated purple band → cream → dark navy band → cream. Max content width ~1200px, 16–24px gutters.
- **Hero:** huge bold 2-line headline (~56–64px desktop), one word highlighted with a lime rectangle behind it, subtitle, three small pill chips with icons, large purple pill CTA with arrow, lifestyle image on the right with floating product cards and tilted badges.
- **Cards:** white, soft shadow, image area on a light tinted background, small corner badge top-left, heart icon top-right, title (1 line, truncate), price bold large, secondary text, full-width purple button at the bottom.
- **Section headers:** bold title + small subtitle on the left, "View All →" link or lime pill button on the right.
- **Header:** dark navy bar with logo (left), rounded white search input with search icon (center), heart + chat icons with count badge, and a purple "Sign In" pill (right). A second navy row holds "Categories" (hamburger) and nav links, plus an outlined lime pill CTA on the right.
- **Footer:** dark navy, logo + tagline, 4 link columns, social icons, trust badges row, copyright line.
- **Motion:** subtle hover lift on cards (`hover:-translate-y-0.5 hover:shadow-lg`), 150–200ms transitions; respect `prefers-reduced-motion`.

---

## PART I — FOUNDATION

---

### Phase F0: Backend Contract Check & Small Gap Endpoints

#### Prompt F0.1 — Audit the Backend Contract and Add Missing Read Endpoints
```text
Before building UI, audit `backend/src/presentation/routes/*.ts` and `backend/src/services/*.ts` and produce `Docs/frontend-api-map.md` listing every endpoint the frontend will call: method, path, auth requirement (public / user / kyc_verified / step_up / admin role), request body or query, and the exact JSON response shape returned by the code.

The frontend needs the following data that the current backend does NOT expose. Add these minimal, read-only endpoints in `backend/` following the existing layered pattern (route → service → model, Zod validation, error envelope, tests):
1. `GET /api/v1/notifications?limit=&before=` (user) → `{ items: [{ _id, type, title, body, deep_link, read_at, created_at }], nextCursor }` from the `notifications` collection, newest first.
2. `POST /api/v1/notifications/read` (user, body `{ ids?: string[] }`, empty = mark all) → `{ updated }`.
3. `GET /api/v1/sale-confirmations/pending` (user) → buyer's `PROMPTED` sale confirmations joined with the listing title/thumbnail and seller display name.
4. `GET /api/v1/listings/mine/:listingId` (user, owner only) → full listing in ANY status (the public `GET /listings/:id` only returns ACTIVE listings, so sellers cannot open their own pending/sold/expired ads).
5. `GET /api/v1/users/:userId/public` (public) → `{ display_name, verified_first_name, is_verified, member_since, active_listings_count }` (never phone, NID, or status details).

Do NOT add: cart, favorites sync, ratings, coupons, or memberships.

Acceptance Criteria:
- `Docs/frontend-api-map.md` exists and matches the code.
- `npm run typecheck` and `npm test` in `backend/` pass, with at least one new test per added endpoint (including an IDOR test for `/listings/mine/:listingId`).
```

---

### Phase F1: Workspace, Design System & App Shell

#### Prompt F1.1 — Upgrade the `web/` Workspace and Implement Design Tokens
```text
Upgrade the existing `web/` Next.js app (it currently has a minimal scaffold: `app/page.tsx`, `login`, `kyc`, `sell`, `chats`, `billing`, `lib/apiClient.ts`). Keep the working logic of `lib/apiClient.ts` (CSRF fetch, refresh-on-401 retry, Idempotency-Key, device fingerprint) and refactor everything else.

Requirements:
1. Install: `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `lucide-react`, `clsx`, `tailwind-merge`, `socket.io-client`, `date-fns`.
2. Folder structure under `web/src/`:
   - `app/` (routes, grouped as `(public)`, `(auth)`, `(account)`)
   - `components/ui/` (primitives), `components/layout/` (Header, SubNav, Footer, Section), `components/listing/`, `components/chat/`, `components/kyc/`
   - `features/` (per-domain hooks: `auth`, `listings`, `chat`, `kyc`, `billing`, `account`, `safety`, `notifications`)
   - `lib/` (`apiClient.ts`, `queryClient.ts`, `format.ts`, `errors.ts`, `constants.ts`, `socket.ts`)
   - `types/api.ts` (TypeScript types copied exactly from `Docs/frontend-api-map.md`)
3. In `app/globals.css` use Tailwind v4 `@theme` to define every token from the **Design System** table (colors, radius, shadows) and set the cream page background.
4. Load "Plus Jakarta Sans" and "Hind Siliguri" via `next/font/google` in `app/layout.tsx`.
5. `lib/format.ts`: `formatBDT(n)` → `৳95,000`, `formatRelative(date)` → "2 hours ago", `conditionLabel(c)`, `categoryLabel(c)`.
6. `lib/constants.ts`: categories, conditions, sort options, `MAX_ACTIVE_LISTINGS = 5`, `MAX_PHOTOS = 6`, `MIN_PHOTOS = 2`, `MAX_PHOTO_MB = 5`.
7. `lib/errors.ts`: `ApiClientError` → user-friendly message + action, per the error-code mapping in the Master Prompt.
8. Add `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:4000/api/v1`) and `NEXT_PUBLIC_SOCKET_URL` (default `http://localhost:4000`) to `web/.env.example`.
9. Set `outputFileTracingRoot` in `next.config.ts` to silence the multiple-lockfile warning, and add `cdn.bechakena.com` to `images.remotePatterns`.

Acceptance Criteria:
- `npm run typecheck` and `npm run build` pass in `web/`.
- A temporary `/design` page renders swatches for every token, all button variants, and badge variants.
```

#### Prompt F1.2 — Section Mapping: Reference Image → Becha-Kena Features
```text
Write `Docs/design/section-map.md` documenting how each section of `Docs/design/ui-reference.jpg` is translated for Becha-Kena. Use exactly this mapping (do not add features that are not in the backend):

| Reference section | Becha-Kena replacement | Data source |
|---|---|---|
| Header: logo, search, heart, cart (badge), "Sign In" | Logo "Becha-Kena" + tagline "Verified Electronics Marketplace", search, heart = **Saved** (localStorage only), cart icon → **Chats** icon with unread dot, Sign In pill / avatar menu | `GET /account/me`, `GET /chats` |
| Sub-nav: Categories, Today's Deals, Bundles, New Arrivals, Trending, Member Zone, "Deal Alerts" | Categories menu, Smartphones, Laptops, Electronics, Just Listed, Near Me; lime outline pill **"+ Post Ad"** | static + `GET /locations` |
| Hero "Great Finds. Better Prices." + chips + "Explore Today's Deals" | "Verified Sellers. Honest Prices." with lime highlight, subtitle "Buy & sell used electronics safely across Bangladesh", chips **100% NID Verified · Real-Time Chat · Free to List**, CTAs **Browse Listings** (purple) + **Post Your Ad** (lime outline); right side: phone/laptop/headphone imagery with floating condition tags (`Like New`, `Brand New`) instead of `-60%` | static |
| Shop By Category (8 tiles) | **Browse by Category**: 3 large tiles (Smartphones, Laptops, Electronics) + **Popular Cities** chips (Dhaka, Chattogram, Sylhet, Rajshahi, Khulna…) | `GET /locations` |
| Daily Deals purple band + countdown + "Add to Cart" | **Just Listed** purple band (newest active listings), no countdown; card badge = condition, button **View & Chat** | `GET /listings?sort=newest&limit=8` |
| Bundle Savings (lime) + Member Exclusive (purple) banners | **Sell in 3 Easy Steps** (lime: Verify NID → Post up to 6 photos → Chat & meet buyer) + **Get Verified with Porichoy** (purple: benefits checklist, CTA "Verify My NID") | static + `/account/me` status |
| Popular Products grid with stars | **Latest Smartphones** grid (no stars): price, condition, area, "x hours ago", Verified badge | `GET /listings?category=SMARTPHONES` |
| Limited Drops dark band "Only 500 Left" | **Laptops Under ৳50,000** dark band, chip shows area instead of stock | `GET /listings?category=LAPTOPS&maxPrice=50000` |
| Grab Your Coupons | **Stay Safe** tips cards: Meet in a public place · Inspect before you pay · Never send advance payment · Report suspicious ads | static |
| "Never Miss a Deal" email subscribe | **Never Miss a Reply** — enable browser notifications CTA (registers device via `POST /account/devices`; hide if not logged in) | `/account/devices` |
| Fast, Secure & Easy Checkout stepper | **How Becha-Kena Works** stepper: Verify → Post/Browse → Chat → Meet & Mark Sold | static |
| Loved By Thousands testimonials | Static testimonials (clearly marketing copy, no review system) | static |
| Footer | Same structure: About, Help (Safety Tips, Posting Rules, FAQ), Company, Legal (Terms, Privacy), social links | static |

Acceptance Criteria:
- `Docs/design/section-map.md` exists with this table plus a short "Removed from reference" list: cart, checkout, coupons, membership/VIP, star ratings, discount percentages, countdown timers, stock counts.
```

#### Prompt F1.3 — UI Primitives
```text
Build reusable, accessible primitives in `web/src/components/ui/` using Tailwind tokens (no external UI kit):
- `Button` (variants: `primary` purple pill, `accent` lime pill, `outline-accent` lime outline, `dark`, `ghost`, `danger`; sizes `sm|md|lg`; `loading` spinner; `asChild`-style Link support)
- `Input`, `Textarea`, `Select`, `Checkbox`, `FileDrop` (drag & drop + preview grid + remove + reorder), `OtpInput` (6 boxes, paste support)
- `Badge` (`condition`, `verified`, `negotiable`, `status`, `danger`), `Chip` (icon + label pills from the hero)
- `Card`, `Skeleton`, `EmptyState`, `Spinner`, `Avatar` (initials fallback)
- `Modal`/`Dialog` (focus trap, Esc to close), `Drawer` (mobile menu), `DropdownMenu`, `Tabs`, `Toast` (global toaster), `Tooltip`
- `Section` (title + subtitle + right-side "View All →" slot) and `Band` (full-width colored band: `cream | purple | dark | lime`)
- `Countdown` (used ONLY for the 24h undo-sold window), `Pagination`

Acceptance Criteria:
- `/design` page shows every primitive and variant; keyboard navigation works in Modal, DropdownMenu, and Tabs.
```

#### Prompt F1.4 — App Shell: Header, Sub-Nav, Footer & Session Provider
```text
Implement the global shell exactly like the reference layout:
1. `Header` (dark navy `brand-950`): logo + tagline, centered rounded search box (submits to `/search?q=`), Saved (heart, count from localStorage), Chats icon (unread dot when any thread has new messages — derive from `GET /chats` `last_message_at` vs a locally stored last-seen time), and either a purple **Sign In** pill or an **Avatar menu** (My Ads, Chats, Billing, Verification, Settings, Logout).
2. `SubNav` (second navy row): Categories dropdown (3 categories + "All"), links Smartphones / Laptops / Electronics / Just Listed / Near Me, and the lime outline **+ Post Ad** pill on the right.
3. Mobile: header collapses to logo + search icon + menu button; `Drawer` contains all links. Add a bottom sticky bar on mobile with Home, Search, Post Ad (center lime), Chats, Account.
4. `Footer` (dark navy) per the section map, with trust row: "NID Verified Sellers", "Real-Time Chat", "Report & Safety Team".
5. `SessionProvider` (`features/auth/useSession.ts`): React Query `['me']` → `GET /account/me`; treat 401 as `null` user; expose `user`, `isVerified` (`status === 'VERIFIED'`), `isRestricted` (`SUSPENDED|BANNED`), `refresh()`.
6. Global banners: `RestrictedBanner` (suspended/banned with `suspended_until` and link to `/appeals`), `UpgradeBanner` on 426, `KycBanner` for logged-in unverified users ("Verify your NID to post ads and chat").
7. `QueryClientProvider` + global `Toaster` in the root layout.

Acceptance Criteria:
- Shell matches the reference at 1440px, 1024px, 768px, and 375px widths.
- Logged-out → "Sign In" shows; after login the avatar menu shows the user's display name; Logout calls `POST /auth/logout`, clears the `['me']` query, and redirects home.
```

---

## PART II — USER APP FEATURES (`web/`)

---

### Phase F2: Authentication (Phone OTP) & Consent

#### Prompt F2.1 — Login / Sign-Up with OTP
```text
Build `/login` (two-panel layout: left purple brand panel with hero illustration and the 3 trust chips, right white form card).

Flow:
1. Step 1 — phone: input with fixed `+880` prefix; validate `^\+8801[3-9]\d{8}$`; `POST /auth/otp/request` `{ phone, purpose: 'LOGIN' }`. Show 5-minute expiry and a 60-second resend timer. Handle `429` with the `Retry-After` countdown and `USER_BANNED`.
2. Step 2 — OTP: `OtpInput`; `POST /auth/otp/verify` `{ phone, otp, platform: 'WEB', displayName?, consents? }` with Idempotency-Key.
   - If the response is `{ needsConsent: true }`, show Step 3 WITHOUT asking for a new OTP (the backend keeps the OTP valid).
   - On success, store the `X-CSRF-Token` response header (apiClient already does this), invalidate `['me']`, and redirect to `?next=` or `/`.
   - Show remaining attempts from `INVALID_OTP` details; on `OTP_EXPIRED` go back to Step 1.
3. Step 3 — new account: display name (3–30 chars) + required checkboxes for Terms (`TERMS` v1.0) and Privacy (`PRIVACY` v1.0), then re-submit verify with `consents`.
4. Add `/terms` and `/privacy` static pages.
5. `RequireAuth` client guard component: redirects to `/login?next=<path>` when `useSession` returns no user.

Acceptance Criteria:
- New user: phone → OTP → consent → logged in. Existing user: phone → OTP → logged in.
- Reloading the page keeps the session (cookie-based); access-token expiry is transparently refreshed by apiClient.
```

---

### Phase F3: Public Discovery (Home, Search, Listing Detail)

#### Prompt F3.1 — Home Page (Server Component) Matching the Reference
```text
Rebuild `web/src/app/(public)/page.tsx` section by section following `Docs/design/section-map.md` and the visual rules of `ui-reference.jpg`:
1. Hero (cream background, lime-highlighted word, chips, two CTAs, right-side imagery with floating condition tags). Use optimized local images in `public/hero/` (placeholder product photos are fine; keep alt text meaningful).
2. Browse by Category (3 tiles with tinted backgrounds + icon/photo, linking to `/search?category=...`) + Popular Cities chips from `GET /locations` (unique cities).
3. **Just Listed** purple band — server-fetch `GET /listings?sort=newest&limit=8`; horizontal scroll on mobile, 4 columns on desktop; "View All →" lime pill to `/search?sort=newest`.
4. Two promo banners side by side: **Sell in 3 Easy Steps** (lime) and **Get Verified with Porichoy** (purple).
5. **Latest Smartphones** grid (6 columns desktop, 2 mobile).
6. **Laptops Under ৳50,000** dark band.
7. Stay Safe tips, Never Miss a Reply (client island), How Becha-Kena Works stepper, testimonials.
Each data section must render an `EmptyState` ("No listings yet — be the first to post!") when the API returns zero items and must not crash if the API is down (show a soft error card).

`ListingCard` component (reused everywhere): photo (`photos[0].thumb_url`, `next/image`), condition badge (top-left), heart Save toggle (top-right, localStorage), title (1 line), `formatBDT(price_bdt)` large, "Negotiable" tag if `negotiable`, `area, city` + relative time, Verified seller badge, full-width purple **View & Chat** button linking to `/listings/[id]`.

Acceptance Criteria:
- Home renders server-side (view source shows listing titles), Lighthouse Performance ≥ 85 and Accessibility ≥ 95 on desktop.
- Visual comparison against `ui-reference.jpg` matches layout, colors, and spacing rhythm.
```

#### Prompt F3.2 — Search & Category Results
```text
Build `/search` (Server Component page + client filter panel):
- Reads URL params: `q, category, condition, city, area, minPrice, maxPrice, sort (newest|price_asc|price_desc), page`.
- Server-fetches `GET /listings` with those params (limit 24) and renders a `ListingCard` grid with `Pagination` driven by `total`.
- Left sidebar (desktop) / bottom-sheet `Drawer` (mobile): category radio, condition checkboxes (send one value; if multiple are selected, filter client-side), city → area cascading selects from `GET /locations`, price range inputs (validate min ≤ max), sort select. Filter changes update the URL (`router.replace`) so results are shareable.
- Active filter chips with "×" to remove, "Clear all".
- `/category/[slug]` (`smartphones|laptops|electronics`) redirects to `/search?category=...` with a category hero header.
- Debounce the header search; respect the backend 60 req/min search limit (show a friendly message on 429).

Acceptance Criteria:
- Changing filters updates results and the URL; back/forward navigation restores the filter state.
- Empty results show a helpful EmptyState with a "Post an ad" CTA.
```

#### Prompt F3.3 — Listing Detail Page
```text
Build `/listings/[id]` (Server Component with `generateMetadata` for SEO/OpenGraph):
- Fetch `GET /listings/:id`; on `404` render a friendly not-found page ("This ad is no longer available — it may be sold or expired").
- Gallery: main image + thumbnails, keyboard arrows, fullscreen lightbox, swipe on mobile.
- Right column card: title, `formatBDT(price)`, Negotiable tag, condition badge, category, area + city, posted relative time, specs table (render known keys per category: Smartphones `brand, model, storage, ram, box_charger_included, imei_last4`; Laptops `brand, model, processor, ram, storage, screen_size`; Electronics `sub_type, brand, model`).
- Seller card: display name, verified first name + "NID Verified" badge, member since (from `GET /users/:id/public` added in F0).
- Primary CTA **Chat with Seller** (client island):
  - Logged out → `/login?next=/listings/[id]`.
  - Not verified → open `KycRequiredModal` linking to `/verify`.
  - Own listing → show "This is your ad" with a link to `/my-ads/[id]`.
  - Otherwise `POST /listings/:id/threads` (Idempotency-Key) → navigate to `/chats/[threadId]`.
- Secondary: Save (heart), Share (Web Share API / copy link), **Report** (opens `ReportModal`, Phase F8).
- Safety tips box below the seller card.
- "More from this category" row (`GET /listings?category=...&limit=6`, excluding the current id).

Acceptance Criteria:
- All four CTA states behave correctly; a `KYC_REQUIRED` API error also opens the KYC modal.
```

---

### Phase F4: NID Verification (Porichoy e-KYC)

#### Prompt F4.1 — Verification Page & Status Tracker
```text
Build `/verify` (RequireAuth) that matches the backend Porichoy flow (`POST /kyc/submissions`, multipart):
1. Status header from `GET /kyc/submissions/latest` (404 = never submitted): stepper **Not Verified → Checking → Verified**, with states `APPROVED` (green success card), `REJECTED` (red card showing a human-readable `reject_reason` and a "Try again" button), `PENDING` with `verification_method: 'MANUAL_FALLBACK'` ("Our team is reviewing your details — usually within 24 hours").
2. Form (react-hook-form + zod):
   - `nid_number` (10, 13, or 17 digits; show the format hint),
   - `typed_full_name` (exactly as on NID, English),
   - `typed_dob` (date picker, output `YYYY-MM-DD`, must be 18+),
   - `selfie` — camera capture via `getUserMedia` with a face-oval overlay and retake, plus file-upload fallback; client-side resize to ≤1600px JPEG and enforce ≤8 MB.
   - Consent checkbox for `KYC_BIOMETRIC` processing (display text only; record via the existing consent flow if the backend supports it, otherwise show it as a required acknowledgement).
3. Submit with `submission_type: 'NEW'` (or `RESUBMIT` after a rejection). Show a full-screen "Verifying with Porichoy…" loader (the call can take up to ~8 s).
4. Handle errors: `NID_BANNED` (blocked message, no retry), `NID_ALREADY_REGISTERED` (explain and link to `/verify/dispute`), `CONFLICT` "open submission exists" (show current status), `UNSUPPORTED_MEDIA_TYPE`, `PAYLOAD_TOO_LARGE`.
5. On `APPROVED`, invalidate `['me']` and show a success screen with CTAs "Post your first ad" and "Browse listings"; if the user arrived from a blocked action (`?next=`), return them there.
6. `/verify/dispute`: NID number + up to 3 evidence images → `POST /kyc/disputes`; show the latest dispute status from `GET /kyc/disputes/latest`.

Acceptance Criteria:
- With backend `PORICHOY_MOCK=true`: a normal name → instantly Verified; a name containing "MISMATCH" → Rejected; a name containing "FALLBACK" → Manual review pending.
- The raw NID number is never stored in localStorage or shown after submission (only last 4 digits).
```

---

### Phase F5: Selling — Post Ad, My Ads, Mark Sold & Undo

#### Prompt F5.1 — Post Ad Wizard
```text
Build `/sell` (RequireAuth + verified; unverified users see the KYC prompt, restricted users see the restricted banner):
- Top: slot meter "3 of 5 active ads used" from `user.active_slot_count`; if 5, block the form with a "Manage my ads" CTA. If the seller has an `OVERDUE` invoice (from `GET /seller/invoices`), block with "Pay your overdue fee to post new ads".
- 4-step wizard with a progress stepper styled like the reference checkout stepper:
  1. **Category & Condition** (large selectable cards).
  2. **Details**: title (10–80), description (20–1500, live counter), price BDT (100–5,000,000), Negotiable toggle, category-specific specs fields (see F3.3), optional IMEI for Smartphones (15 digits; warn it is hashed and only the last 4 are shown).
  3. **Photos**: `FileDrop` 2–6 images, JPEG/PNG/WebP ≤5 MB each, drag to reorder (first = cover), client-side preview.
  4. **Location & Review**: city/area from `GET /locations` (default to `user.default_city/default_area`), full preview using `ListingCard` + detail layout.
- Submit as `multipart/form-data` to `POST /listings` (fields: `category, condition, title, description, price_bdt, negotiable, city, area, imei?, specs` as a JSON string, `photos` ×N) with an upload progress bar (use `XMLHttpRequest` for progress or show an indeterminate bar) and an Idempotency-Key generated once per wizard session (so retries do not create duplicates).
- Success screen: "Your ad is being checked and will be live shortly" (status `PENDING_CHECK`), links to My Ads and the ad.
- Errors: `LISTING_LIMIT_REACHED`, `IMEI_BLOCKED_STOLEN`, `KYC_REQUIRED`, `VALIDATION_ERROR` (map `details` back to wizard fields and jump to that step).
- Save wizard draft (text fields only, no files) in localStorage.

Acceptance Criteria:
- A verified user can post an ad end-to-end; it appears in My Ads as Pending Check and then Active once the worker promotes it.
```

#### Prompt F5.2 — My Ads Dashboard
```text
Build `/my-ads` and `/my-ads/[id]` (RequireAuth):
- Tabs with counts: **Active**, **Pending** (`PENDING_CHECK`, `FLAGGED_REVIEW`), **Sold**, **Expired**, **Rejected/Removed** (`REJECTED`, `REMOVED_BY_ADMIN`, `HIDDEN_SUSPENSION`) — data from `GET /listings/mine?status=`.
- Row/card per ad: cover, title, price, status badge, published/expires dates, chat-activity indicator.
- Actions by status:
  - Active: **Edit** (modal: title, description, price, negotiable → `PATCH /listings/:id`), **Mark as Sold**, **Delete** (confirm dialog → `DELETE /listings/:id`).
  - Sold: **Undo Sold** with a live `Countdown` until `sold_at + 24h`; hide after expiry.
  - Expired: **Renew** (`POST /listings/:id/renew`; handle `LISTING_LIMIT_REACHED`).
  - Rejected/Removed: show the reason and an **Appeal** link (`/appeals/new?type=LISTING_REMOVAL&id=`).
- **Mark as Sold** modal: optionally pick the buyer from people who chatted about this ad (filter `GET /chats` threads by `listing_id`, show the other party's name), then `POST /listings/:id/mark-sold` `{ buyer_id? }`. After success show the issued fee invoice summary (`invoice.total_bdt`, due date, or "Paid with credit") with a **Pay now** button to `/billing`.
- `/my-ads/[id]` uses `GET /listings/mine/:listingId` (F0) to show any status, with the same actions.

Acceptance Criteria:
- Mark Sold → invoice summary → Undo Sold within 24h restores the ad to Active and the slot count updates in the header/slot meter.
```

---

### Phase F6: Real-Time Chat

#### Prompt F6.1 — Chat Inbox & Conversation Room (Socket.IO `/v1`)
```text
Build chat in `web/` (RequireAuth + verified to send; read-only access is allowed for existing threads):
1. `lib/socket.ts`: singleton `io(`${NEXT_PUBLIC_SOCKET_URL}/v1`, { withCredentials: true, transports: ['websocket'] })` — the gateway authenticates with the `bk_session` cookie. Reconnect with backoff; expose connection state for a small "Reconnecting…" indicator. On `connect_error` with `SESSION_REVOKED`/`UNAUTHORIZED`, call the refresh endpoint once and reconnect, else log out.
2. `/chats` inbox (`GET /chats`): two-pane layout on desktop (list left, room right), single pane on mobile. Each row: listing thumbnail + title + price (`listing_snapshot`), other party, last message time, status pill from `effectiveStatus` (`ACTIVE`, `BLOCKED`, `READ_ONLY_LISTING_CLOSED`, `LOCKED_MODERATION`), unread dot.
3. `/chats/[threadId]` room:
   - Load history `GET /chats/:threadId/messages?limit=50`; infinite scroll up with `beforeSeq`; on reconnect fetch `afterSeq=<last seq>` to catch up.
   - `socket.emit('thread:join', threadId, ack)`; listen to `message:new` (dedupe by `_id` and `client_msg_id`), `typing:start/stop`, `thread:read`.
   - Send: optimistic bubble with a generated `client_msg_id`, `socket.emit('message:send', { threadId, body, clientMsgId }, ack)`; on ack failure or socket down, fall back to `POST /chats/:threadId/messages`; show a retry icon on failure. Max 1000 chars, Enter to send, Shift+Enter newline.
   - Emit typing events (throttled) and `thread:read` when the window is focused; also call `POST /chats/:threadId/read`.
   - Header: listing mini-card (link to ad), other party name + verified badge, menu: **Block user** (`POST /account/blocks`), **Report** (`ReportModal` with `target_type: 'CHAT'`).
   - When `effectiveStatus !== 'ACTIVE'`, replace the composer with a read-only banner explaining why (blocked / listing closed / under moderation).
   - Inline safety reminder at the top of every new thread.
4. Handle `RATE_LIMIT_EXCEEDED` (30 msgs/min) gracefully.

Acceptance Criteria:
- Two browsers (buyer and seller) exchange messages in real time; disconnecting Wi-Fi and reconnecting catches up missed messages without duplicates.
```

---

### Phase F7: Seller Billing & Buyer Sale Confirmation

#### Prompt F7.1 — Billing Page, Checkout Redirect & Sale Confirmations
```text
Build `/billing` (RequireAuth):
- Summary cards: Total due, Overdue (red), Paid this month, Available credits.
- Invoice table from `GET /seller/invoices`: invoice number, listing, `base_bdt + vat_bdt = total_bdt`, status badge (`PENDING`, `OVERDUE`, `PAID`, `VOIDED`), due date, dispute status.
- **Pay** (PENDING/OVERDUE): choose SSLCommerz or bKash → `POST /seller/invoices/:id/checkout` `{ provider }` → `window.location.assign(checkoutUrl)`.
- `/billing/return` page: handles the gateway return (`?status=success|fail|cancel&invoice=`), polls `GET /seller/invoices` for up to 30 s until the invoice is `PAID`, then shows a receipt.
- `/billing/mock-checkout` (dev only, rendered only when `process.env.NODE_ENV !== 'production'`): shows the mock payment page that the backend's `PAYMENT_MOCK` checkout URL points to, with "Simulate success/fail" buttons (success calls the dev webhook helper or simply redirects to `/billing/return`).
- **Dispute** (within the dispute window): confirm modal → `POST /seller/invoices/:id/dispute`.
- Explain the flat-fee model in a small info card ("You only pay a small flat fee after an item is sold").

Sale confirmations (buyer side):
- A banner on `/` and `/chats` when `GET /sale-confirmations/pending` (F0) returns items: "Did you buy *iPhone 14 Pro* from *Rahim*?" with **Yes, I bought it** / **No** → `POST /sale-confirmations/:id/respond` `{ decision: 'CONFIRMED' | 'DECLINED' }`.

Acceptance Criteria:
- With `PAYMENT_MOCK=true`, Mark Sold → Pay → mock checkout → return page → invoice shows PAID.
```

---

### Phase F8: Account, Safety, Appeals & Notifications

#### Prompt F8.1 — Settings, Sessions, Blocks & Account Deletion
```text
Build `/settings` (RequireAuth) with tabs:
1. **Profile**: display name, default city/area (`PATCH /account/me`); read-only phone (masked `+88017••••••01`), verification status with link to `/verify`.
2. **Security**: active sessions (`GET /auth/sessions`) showing device, last used, current-session badge; revoke one (`DELETE /auth/sessions/:id`); "Log out of all devices" (`POST /auth/logout-all`).
3. **Blocked users**: list (`GET /account/blocks`) + unblock (`DELETE /account/blocks/:id`).
4. **Privacy**: consent history (`GET /account/consents`).
5. **Delete account** (danger zone): explains consequences; requires Step-Up — request OTP (`POST /auth/otp/request` `{ purpose: 'STEP_UP' }`), verify (`POST /auth/step-up/verify`), then `DELETE /account/me`. If the API returns `CONFLICT` with `unpaidInvoices`, list them with a link to `/billing`.

Acceptance Criteria:
- Revoking another session logs that browser out on its next request; deleting an account with an unpaid invoice is blocked with a clear message.
```

#### Prompt F8.2 — Report Modal, Appeals & Notifications Center
```text
1. `ReportModal` (shared): `target_type` (`LISTING` | `USER` | `CHAT`), reason radio (Scam / Fake or stolen item / Wrong category / Offensive / Other), optional note (≤500) → `POST /reports`. Handle "already reported" (`CONFLICT`).
2. `/appeals` (allowed even for SUSPENDED/BANNED users): list `GET /appeals` with status badges; `/appeals/new?type=&id=` form: `enforcement_type` (`SUSPENSION`, `PERMANENT_BAN`, `LISTING_REMOVAL`, `FEE_INVOICE`), `enforcement_id`, statement (10–1000) → `POST /appeals`.
3. Notifications: bell icon in the header with unread count, dropdown with the latest 10, and `/notifications` full page (`GET /notifications`, `POST /notifications/read` — added in F0). Clicking a notification follows `deep_link`.
4. Optional push (feature-flagged with `NEXT_PUBLIC_FCM_ENABLED`): request browser permission and register the token via `POST /account/devices` `{ fingerprint_hash, platform: 'WEB', fcm_token }`.

Acceptance Criteria:
- A suspended user can still open `/appeals` and submit an appeal while posting/chatting stays blocked.
```

#### Prompt F8.3 — Static, Error & Utility Pages
```text
Add: `/safety` (detailed safety guide), `/how-it-works`, `/faq`, `/terms`, `/privacy`, `/saved` (localStorage saved listings re-fetched via `GET /listings/:id`, dropping ones that now 404), custom `not-found.tsx`, `error.tsx` (shows `requestId` when available), and `loading.tsx` skeletons for home, search, listing detail, my-ads, and chats.

Acceptance Criteria:
- Every route has a loading state and a graceful error state; no unhandled promise rejections in the console.
```

---

## PART III — ADMIN PORTAL (`admin/`)

---

### Phase F9: Admin Shell, 2FA Login & Dashboard

#### Prompt F9.1 — Admin Workspace, Shell & Login
```text
Upgrade `admin/` (keep the working CSRF logic in `lib/adminApi.ts`). Reuse the same design tokens, but use an operations layout: dark navy (`brand-950`) left sidebar, cream content area, compact data tables.

1. `/login`: email, password, 6-digit TOTP → `POST /admin/auth/login` `{ email, password, totp_code }`; handle lockout and rate limit (5 per 15 min). No "remember me".
2. `AdminSession` provider: after login keep `{ email, full_name, role }` in memory/sessionStorage; on any 401 redirect to `/login`. Logout → `POST /admin/auth/logout`.
3. Sidebar items filtered by role (`ADMIN_SUPER` sees everything; `ADMIN_MODERATOR` sees queues/moderation/appeals; config, audit logs, and legal are SUPER only): Dashboard, KYC Queue, NID Disputes, Moderation, Ban Proposals, Appeals, Fee Disputes, Fraud Signals, Audit Logs, Legal Requests, Settings.
4. `/` Dashboard: counters for open KYC fallback submissions, open moderation cases (with SLA breaches highlighted), pending ban proposals, open appeals, unresolved fraud signals — computed from the list endpoints.
5. Security headers in `next.config.ts`: strict CSP, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `robots: noindex`.

Acceptance Criteria:
- Admin can log in with TOTP and sees only the menu items their role allows.
```

### Phase F10: Admin Queues & Enforcement

#### Prompt F10.1 — KYC Fallback Queue & NID Disputes
```text
1. `/kyc-queue` (`GET /admin/kyc/queue`): table of open submissions (Porichoy fallback / manual review) with type, NID last 4, flags, claimed-by, age. Row action **Claim** (`POST /admin/kyc/:id/claim`, show the 15-minute claim timer; handle "already claimed").
2. Review drawer: Porichoy context (`verification_method`, `porichoy_status`, `porichoy_tx_id`), selfie viewer from `GET /admin/kyc/:id/media/selfie` (60-second signed URL; also try `front`/`back`/`video` and hide those that 404), with a CSS watermark overlay of `adminEmail + timestamp`, `draggable=false`, context-menu disabled, and auto-hide after 60 s with a "Reload image" button.
3. Decision panel: **Approve** (requires `verified_first_name`), **Reject** (reason select), **Request Recapture**, **Flag Forgery** → `POST /admin/kyc/:id/decision` (Idempotency-Key). Confirm dialogs for destructive decisions.
4. `/kyc-disputes` (`GET /admin/kyc/disputes`): resolve as `RESOLVED_TRUE_OWNER` or `REJECTED` (`POST /admin/kyc/disputes/:id/resolve`) with a warning that resolving for the true owner unlinks the NID from the current holder.

Acceptance Criteria:
- Two admins cannot both claim the same submission; every media view creates an audit log entry (visible in F11).
```

#### Prompt F10.2 — Moderation, Strikes, Four-Eyes Bans, Appeals & Fee Disputes
```text
1. `/moderation` (`GET /admin/moderation/cases`): sortable by priority and SLA deadline, SLA badge (green / amber at 75% / red when breached). Claim (`POST /admin/moderation/cases/:id/claim`). Case drawer: subject user, sub-items (reported listings/users/chats), report count; actions **Dismiss**, **Remove listing** (pick listing → `decision: 'REMOVE_LISTING', listing_id`), **Escalate** (`POST /admin/moderation/cases/:id/decision`), **Issue strike** (`POST /admin/users/:userId/strikes` `{ case_id, reason_code }`, show the resulting suspension), **Propose permanent ban**.
2. `/bans` (`GET /admin/enforcement/ban-proposals`): create proposal (`POST .../ban-proposals` with justification ≥10 chars); approve/reject (`POST .../:id/decide`). **Hide the Approve button when `proposer_id === currentAdminId`** and still handle `FOUR_EYES_VIOLATION` from the API.
3. `/appeals` (`GET /admin/appeals`): decide `APPROVED`/`REJECTED` with a note (`POST /admin/appeals/:id/decide`); show a Segregation-of-Duties notice and handle `SEGREGATION_VIOLATION`.
4. `/fee-disputes`: invoices with open disputes → `WAIVED` / `UPHELD` (`POST /admin/invoices/:id/dispute-decision`).
5. `/fraud-signals` (`GET /admin/fraud-signals`): read-only table with type, score, subject, metadata viewer.

Acceptance Criteria:
- A full flow works: report → case → strike → suspension visible to the user; ban proposed by admin A can only be approved by admin B.
```

### Phase F11: Super-Admin Tools

#### Prompt F11.1 — Audit Logs, App Config & Legal Requests
```text
(ADMIN_SUPER only)
1. `/audit-logs` (`GET /admin/audit-logs?limit=`): filterable table (action type, admin, target, date), JSON metadata viewer, CSV export (client-side).
2. `/settings`: editable `app_config` keys (`flat_fee_bdt`, `vat_percent`, `max_active_slots`, `listing_ttl_days`, `min_supported_app_version`, `deprecated_versions`) with typed inputs and a confirm dialog → `PATCH /admin/config` `{ key, value }`.
3. `/legal`: create legal request (authority, case ref, target user id, scope fields multi-select, legal sign-off ref) → `POST /admin/legal-requests`, with a prominent warning that every action is audited.

Acceptance Criteria:
- Non-super admins get a 403 page for these routes even if they type the URL directly.
```

---

## PART IV — QUALITY, PERFORMANCE & RELEASE

---

### Phase F12: Testing, Accessibility, Performance & Deployment

#### Prompt F12.1 — Automated Frontend Tests
```text
Add tests to both apps:
1. Unit/component (Vitest + Testing Library + `msw` for API mocking): `formatBDT`, error mapping, `OtpInput`, `FileDrop` validation, `ListingCard`, Post Ad wizard validation, chat message dedupe/reducer, `RequireAuth` redirects.
2. E2E (Playwright, against the real backend running with all `*_MOCK=true` flags and a seeded database):
   - OTP login (read the mock OTP from backend logs or add a dev-only test hook guarded by `NODE_ENV=test`) → Porichoy verify → post ad → second user chats → mark sold → mock payment → invoice PAID.
   - Search filters and listing detail CTA states.
   - Admin: login with TOTP (generate code from the seeded secret) → claim fallback KYC → approve.
3. Add `npm run test` and `npm run test:e2e` scripts and wire them into `.github/workflows/ci.yml` (frontend job).

Acceptance Criteria:
- All unit tests and the E2E happy paths pass locally and in CI.
```

#### Prompt F12.2 — Accessibility, SEO, Performance & Responsive QA
```text
1. Run axe (via Playwright) on home, search, listing detail, login, sell, chats, and settings — zero serious/critical violations.
2. SEO: `generateMetadata` on listing/search/category pages, `sitemap.ts` (active listings + categories), `robots.ts` (disallow `/my-ads`, `/chats`, `/billing`, `/settings`), OpenGraph images for listings.
3. Performance: `next/image` with proper `sizes`, lazy-load below-the-fold bands, prefetch listing detail on card hover, bundle analysis (`@next/bundle-analyzer`) — keep first-load JS for `/` under 150 kB.
4. Responsive QA at 375 / 768 / 1024 / 1440 px against `Docs/design/ui-reference.jpg`; fix overflow, tap targets (≥44px), and sticky mobile bar overlap.

Acceptance Criteria:
- Lighthouse (mobile) for `/` and `/listings/[id]`: Performance ≥ 80, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95.
```

#### Prompt F12.3 — Production Build & Deployment
```text
1. Environment files: `frontend/web/.env.example` (`NEXT_PUBLIC_API_BASE_URL=https://api.bechakena.com/api/v1`, `NEXT_PUBLIC_SOCKET_URL=https://api.bechakena.com`, `NEXT_PUBLIC_FCM_ENABLED`) and `frontend/admin/.env.example` (`NEXT_PUBLIC_API_BASE_URL`).
2. Backend alignment checklist (document, do not change silently): `WEB_ORIGIN` / `ADMIN_ORIGIN` match the deployed domains (CORS + Socket.IO), cookies use `Secure` + correct domain in production, CSP `connect-src` includes the API and WebSocket origins.
3. Add `Dockerfile` for `frontend/web/` and `frontend/admin/` (Next.js `output: 'standalone'`) and services in `docker-compose.yml`; document Vercel deployment as an alternative (uploads still go directly to the API, never through Vercel functions).
4. Release checklist in `Docs/frontend-release-checklist.md`: mock checkout page disabled in production, no `console.log` of user data, error pages show `requestId`, admin portal behind Cloudflare Access / IP allowlist, `noindex` on admin.

Acceptance Criteria:
- `npm run build` passes for both apps; `docker compose up` serves web on :3000 and admin on :3001 talking to the API on :4000.
```

---

## Appendix A — Route Map (`web/`)

| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Home (reference-image layout) |
| `/search`, `/category/[slug]` | Public | Results + filters |
| `/listings/[id]` | Public | Listing detail + Chat CTA |
| `/saved` | Public (localStorage) | Saved ads |
| `/login` | Guest | Phone OTP + consent |
| `/verify`, `/verify/dispute` | User | Porichoy NID verification, NID dispute |
| `/sell` | Verified | Post Ad wizard |
| `/my-ads`, `/my-ads/[id]` | User | Manage ads, mark sold, undo, renew |
| `/chats`, `/chats/[threadId]` | User (send: Verified) | Real-time chat |
| `/billing`, `/billing/return`, `/billing/mock-checkout` (dev) | User | Seller fee invoices |
| `/notifications` | User | Notification center |
| `/settings` | User | Profile, sessions, blocks, privacy, delete account |
| `/appeals`, `/appeals/new` | User (incl. suspended/banned) | Appeals |
| `/safety`, `/how-it-works`, `/faq`, `/terms`, `/privacy` | Public | Static content |

## Appendix B — Route Map (`admin/`)

| Route | Role | Purpose |
|---|---|---|
| `/login` | Guest | Email + password + TOTP |
| `/` | Any admin | Dashboard counters |
| `/kyc-queue`, `/kyc-disputes` | Moderator+ | Porichoy fallback review, NID disputes |
| `/moderation` | Moderator+ | Cases, strikes, listing removal |
| `/bans` | Moderator+ | Four-eyes ban proposals |
| `/appeals` | Moderator+ | Appeal decisions (segregation of duties) |
| `/fee-disputes`, `/fraud-signals` | Moderator+ | Billing disputes, fraud signals |
| `/audit-logs`, `/settings`, `/legal` | Super admin | Audit, app config, legal requests |
