# System Architecture: Becha-Kena

> **Architecture Style:** Layered Monolith (Modular, single deployable Express.js backend + Next.js frontend)  
> **Core Stack:** Next.js (App Router, TypeScript) · Express.js (TypeScript) · MongoDB Atlas  
> **Source Requirements:** [PRD.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/PRD.md)  
> **Status:** Revision 6 (consistency and hardening). The KYC process is fully manual (Section 13), billing is a flat fee per sold ad (13.7), and Section 14 lists the Revision 6 corrections. Where an older section conflicts with Section 12, 13 or 14, the later section wins; stale Porichoy/vendor text has been removed.

---

## 1. Architecture Overview & Guiding Principles

Becha-Kena is designed as a **Layered Monolith** so a lean team can ship the MVP quickly while enforcing strict domain boundaries (Auth, KYC, Listings, Chat, Moderation, Admin) that can later be extracted into standalone services if scale demands it.

### Core Architectural Principles
1. **Strict Layer Isolation:** HTTP/WebSocket controllers never talk directly to MongoDB or external SDKs; all business rules live in the **Service Layer** and all persistence/vendor calls go through **Repositories & Infrastructure Adapters**.
2. **Security-First for NID & Biometrics:** Zero raw NID lookup storage (KMS-keyed `HMAC-SHA256`), dual-bucket storage isolating KYC PII from public listing photos, server-side EXIF GPS stripping, and instant session revocation via Redis.
3. **ACID Consistency + Outbox Reliability:** Multi-entity mutations (Permanent NID Ban, Suspension, Mark Sold, Delete Account) execute inside MongoDB Atlas multi-document ACID transactions paired with a Transactional Outbox for notifications and socket disconnects.
4. **Bangladesh Network & Device Readiness:** Aggressive client/server WebP compression, zero-egress CDN caching, resumable per-photo uploads, and primary + fallback local SMS gateways.

### High-Level System Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          CLIENTS (Browser / PWA)                        │
│  ┌────────────────────────────────┐  ┌────────────────────────────────┐ │
│  │  Next.js User App (Buyer/Seller│  │  Next.js Admin Portal (/admin) │ │
│  │  SSR/RSC + PWA + Socket Client │  │  2FA + Role-Scoped Queues      │ │
│  └───────────────┬────────────────┘  └───────────────┬────────────────┘ │
└──────────────────┼───────────────────────────────────┼──────────────────┘
                   │ HTTPS (TLS 1.2+) / WSS            │ HTTPS + VPN/IP Allowlist
                   ▼                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                 EXPRESS.JS LAYERED MONOLITH (Node.js / TS)              │
│                                                                         │
│  [1. Presentation Layer]  REST Routes · Socket.IO · Zod Validation      │
│                           Auth / RBAC / Rate-Limit / Idempotency MW     │
│                                      │                                  │
│  [2. Application Layer]   AuthSvc · KycSvc · ListingSvc · ChatSvc       │
│                           ReportSvc · ModerationSvc · AppealSvc         │
│                           NotificationSvc · AuditSvc                    │
│                                      │                                  │
│  [3. Domain & Data Layer] Repositories (Mongoose/Native Driver)         │
│                           State Machines (User, Listing, Case, Chat)    │
│                                      │                                  │
│  [4. Infrastructure Layer] Storage · SMS · Pay/GW · FCM · KMS · BullMQ  │
└──────┬───────────────────────┬───────────────────────┬──────────────────┘
       │                       │                       │
       ▼                       ▼                       ▼
┌──────────────┐      ┌─────────────────┐     ┌──────────────────────────┐
│ MongoDB Atlas│      │ Redis (Upstash/ │     │ External Services        │
│ - ReplicaSet │      │ Redis Cloud)    │     │ - R2 (public media only) │
│ - ACID Txns  │      │ - Revoked JWTs  │     │ - GCS CMEK (KYC private) │
│ - AtlasSearch│      │ - Rate Limits   │     │ - BD SMS (Primary+Backup)│
│ - TTL Indexes│      │ - Idempotency   │     │ - Firebase FCM (Push)    │
│              │      │ - BullMQ Queues │     │ - Cloud KMS (HMAC Key)   │
└──────────────┘      └─────────────────┘     └──────────────────────────┘
```

---

## 2. Layered Monolith Structure (Express.js Backend)

### 2.1 Four Strict Architectural Layers

| Layer | Responsibility | Allowed Dependencies |
| :--- | :--- | :--- |
| **1. Presentation Layer** (`routes/`, `controllers/`, `middlewares/`, `sockets/`) | Parse HTTP/WS requests, validate input schemas (`Zod`), enforce Auth/RBAC/Rate-Limit/`Idempotency-Key`, map service results to HTTP status codes (`200`, `403`, `409`). | Application Services only |
| **2. Application Layer** (`services/`) | Orchestrate PRD user flows (A–D), enforce business rules (5-ad cap, segregation of duties, mutual block checks), open MongoDB ACID transactions, write Outbox & Audit Log events. | Domain, Repositories, Infrastructure interfaces |
| **3. Domain & Repository Layer** (`domain/`, `repositories/`) | Enforce status transition state machines (`User`, `Listing`, `ModerationCase`, `ChatThread`), encapsulate MongoDB queries, atomic `findOneAndUpdate` queue locks, and schema models. | MongoDB Driver / Mongoose |
| **4. Infrastructure Layer** (`infrastructure/`) | Vendor adapters behind TypeScript interfaces: `SmsProvider`, `KycProvider`, `StorageProvider`, `KmsProvider`, `PushProvider`, `ImageProcessor` (`sharp`), and `BullMQ` workers. | External SDKs, Redis, Cloud APIs |

### 2.2 Proposed Backend Directory Layout

```text
backend/
├── src/
│   ├── config/                 # Env validation (Zod), DB, Redis, KMS, Socket config
│   ├── middlewares/            # auth.mw.ts, rbac.mw.ts, rateLimit.mw.ts, idempotency.mw.ts, error.mw.ts
│   ├── presentation/
│   │   ├── routes/             # auth, kyc, users, listings, chats, reports, appeals, admin/*
│   │   ├── controllers/        # Thin request/response handlers
│   │   ├── validators/         # Zod schemas (per-category listing schemas, NID regex, BD phone)
│   │   └── sockets/            # Socket.IO auth handshake, chat events, disconnect handler
│   ├── services/               # auth.service.ts, kyc.service.ts, listing.service.ts, chat.service.ts,
│   │                           # report.service.ts, moderation.service.ts, appeal.service.ts,
│   │                           # notification.service.ts, audit.service.ts
│   ├── domain/
│   │   ├── state-machines/     # Allowed transitions for User, Listing, Case, ChatThread
│   │   └── errors/             # Typed domain errors (LISTING_CLOSED 409, CLAIM_EXPIRED 409, etc.)
│   ├── repositories/           # MongoDB data-access modules + ACID session helpers
│   ├── infrastructure/
│   │   ├── kyc/                # ManualReviewProvider behind KycProvider (Porichoy/vendor deferred)
│   │   ├── sms/                # Primary + Fallback Bangladesh SMS adapter
│   │   ├── storage/            # R2/S3 dual-bucket adapter + 60s pre-signed URLs
│   │   ├── media/              # file-type magic bytes + sharp EXIF stripping & WebP resize
│   │   ├── kms/                # KMS-keyed HMAC-SHA256 nid_hash + envelope encryption
│   │   ├── push/               # Firebase Cloud Messaging (FCM) adapter
│   │   └── queue/              # BullMQ queues, Outbox dispatcher, Cron jobs
│   ├── app.ts                  # Express app wiring
│   └── server.ts               # HTTP + Socket.IO bootstrap & graceful shutdown
```

---

## 3. Frontend Architecture (Next.js App Router)

### 3.1 Route & App Structure
- **Public & SEO Pages (SSR / RSC):** Home Feed (`/`), Search & Category Feeds (`/category/[slug]`), and Listing Detail (`/listings/[id]`) render server-side for fast initial paint on Bangladesh 3G/4G networks and social/link previews.
- **Authenticated User App (Client Components + Protected Layouts):**
  - `/verify` — Guided camera overlay for NID Front/Back and a live-challenge video (identical on web, Android and iOS: typed details, NID front/back, and a 3-5 second live-challenge video with a one-time code; everything goes to **manual review**; gallery upload is blocked; optional free on-device OCR only pre-fills fields). Draft captures kept encrypted in IndexedDB/WebCrypto sandbox (30m TTL, auto-wiped on submit/logout).
  - `/post-ad` & `/my-ads` — Per-category dynamic forms (Smartphones, Laptops, Electronics), individual per-photo upload progress & retry, local `DRAFT` autosave.
  - `/messages` — Real-time Socket.IO chat with persistent safety banner, reconnect sync (`GET /chats/:id/sync`), and instant lock state rendering.
  - `/settings` — Profile, Blocked Users/Unblock, In-App Notifications Inbox, Change Phone Number, Logout, Account Deletion.
- **Admin Portal (`/admin/*` — or `admin.bechakena.com` subdomain):**
  - Isolated layout, stricter cookie/CSRF policy, TOTP 2FA gate, and role-scoped sidebar (Support Admin vs. Super Admin) for KYC Queue, Listing Moderation, Grouped Reports, Appeals, Fraud Dashboard, Audit Logs, and Admin Management.

### 3.2 Frontend-to-Backend Communication
- **Direct API Topology (Revision 2):** Browsers call Express directly at `api.bechakena.com` (same registrable domain as the web app, CORS with credentials, `HttpOnly` cookies set by the API host), so JavaScript never reads tokens. Next.js server components forward the user's cookie only for server-side GET rendering. **Uploads (listing photos, KYC, appeal evidence) never pass through Next.js/Vercel route handlers** (body limit ~4.5 MB) — they go straight to Express or to pre-signed temp-bucket URLs.
- **Client State & Caching:** TanStack Query (React Query) for feed caching/offline fallback + optimistic retry UI on chat messages; Socket.IO client for live messaging and thread status updates.

---

## 4. Database Architecture (MongoDB Atlas)

MongoDB Atlas (Replica Set M10+ recommended for production; M0/M2 works for dev) natively provides **multi-document ACID transactions**, **Atlas Search**, and **TTL indexes**.

### 4.1 Core Collections & Key Fields

| Collection | Key Fields | Critical Indexes & Constraints |
| :--- | :--- | :--- |
| `users` | `_id`, `phone_number`, `display_name`, `role`, `status`, `nid_hash`, `nid_hash_key_v`, `nid_ref_encrypted`, `verified_at`, `suspended_until`, `default_city`, `default_area`, `trusted_device_ids[]`, `lifetime_kyc_attempts`, `active_slot_count`, `phone_active`, `nid_active`, `phone_released_at`, `last_login_at`, `pending_intent`, `risk_flags[]` | Unique partial index on `phone_number` where `phone_active: true` (set `false` on deletion, migration and D.11 release; MongoDB partial indexes do not support `$ne`) (the phone is released from `BANNED`/migrated rows by the D.11 reset so recycled-SIM owners can register); **Unique partial index on `nid_hash`** where `nid_active: true` (set `false` when the account is deleted); index on `(status, suspended_until)` for auto-expiry cron. |
| `banned_nid_hashes` | `_id`, `nid_hash`, `key_version`, `original_user_id`, `banned_by_admin_id`, `reason_code`, `created_at` | **Unique index on `nid_hash`** (instant O(1) ban-evasion detection in Flow A.3). |
| `kyc_submissions` | `_id`, `user_id`, `status`, `front_key`, `back_key`, `evidence_pack_keys`, `is_open`, `submission_type` (`NEW`/`RESUBMIT`/`STEP_UP`/`MIGRATION`/`DISPUTE`), `typed_fields_encrypted`, `admin_confirmed_fields_encrypted`, `flags[]` (`DUPLICATE_NID`, `BANNED_NID`, `STEP_UP_HASH_MISMATCH`), `challenge_code`, `challenge_expires_at`, `video_key`, `reviewer_id`, `decision`, `reject_reason`, `review_minutes`, `claimed_by`, `claim_expires_at`, `retention_purge_at`, `created_at` | Index on `(status, created_at)` for FIFO manual queue; index on `retention_purge_at` for automated PII purge worker. |
| `listings` | `_id`, `seller_id`, `category`, `title`, `description`, `price_bdt`, `negotiable`, `condition`, `specs` (category-specific), `city`, `area`, `photos[]`, `status`, `reject_retries`, `published_at`, `expires_at` | **Atlas Search Index** (`title`, `description`, `category`, `city`, `area`, `price_bdt`, `condition`, `status`); compound index `(seller_id, status)` for 5-ad cap check; index `(status, expires_at)` for 30-day expiry cron. |
| `chat_threads` | `_id`, `listing_id`, `buyer_id`, `seller_id`, `lock_flags[]` (`BLOCKED_BY_BUYER`, `BLOCKED_BY_SELLER`, `LISTING_CLOSED:<reason>`, `PARTY_RESTRICTED`), `listing_snapshot` (title, price, photo at thread creation), `last_message_at`; effective status is **derived** (empty flags = `ACTIVE`), never stored | Unique compound index `(listing_id, buyer_id)`; index `(buyer_id, last_message_at)` and `(seller_id, last_message_at)` for inbox. |
| `messages` | `_id`, `thread_id`, `sender_id`, `body`, `created_at` | Compound index `(thread_id, created_at)` for pagination & reconnect sync. |
| `blocks` | `_id`, `blocker_id`, `blocked_id`, `created_at` | Unique compound index `(blocker_id, blocked_id)` (supports directed mutual blocking). |
| `moderation_cases` | `_id`, `subject_user_id`, `target_type`, `target_id`, `sub_items[]`, `priority` (`HIGH`/`MEDIUM`/`LOW`), `priority_rank` (`1`/`2`/`3`), `status`, `is_open`, `report_count`, `claimed_by`, `claim_expires_at`, `sla_deadline_at` | Compound index `(status, priority_rank, created_at)` for atomic priority queue claiming; unique partial index `(subject_user_id)` where `is_open: true` (one case per reported user). |
| `appeals` | `_id`, `user_id`, `enforcement_type`, `enforcement_id`, `issued_by_admin_id`, `statement`, `evidence_keys[]`, `status`, `reviewer_admin_id`, `decision_note` | Index `(status, enforcement_type, created_at)`; application enforces `reviewer_admin_id != issued_by_admin_id`. |
| `notifications` | `_id`, `user_id`, `type`, `title`, `body`, `deep_link`, `read_at`, `created_at` | Compound index `(user_id, created_at)`; **TTL index** (`90 days` on `created_at`). |
| `audit_logs` | `_id`, `timestamp_utc`, `admin_id`, `admin_role`, `action_type`, `target_type`, `target_id`, `reason_code`, `ip_address` | Index `(admin_id, timestamp_utc)` and `(target_id, timestamp_utc)`. App DB user granted `insert` & `find` only (no `update`/`delete` — append-only). |
| `outbox_events` | `_id`, `event_type`, `payload`, `status` (`PENDING`/`PROCESSED`/`FAILED`), `created_at` | Index `(status, created_at)` + TTL cleanup on processed events after 7 days. |

### 4.2 MongoDB Implementation of PRD Concurrency & Consistency Patterns
- **Atomic Admin Queue Claims (No Double-Claiming):**
  ```ts
  // MongoDB equivalent of SELECT ... FOR UPDATE SKIP LOCKED
  await ModerationCase.findOneAndUpdate(
    {
      status: { $in: queueStatusesForRole }, // Support Admin: OPEN, IN_REVIEW; Super Admin: also ESCALATED_SUPER_ADMIN
      subject_user_id: { $ne: adminLinkedUserId }, // recusal
      $or: [{ claim_expires_at: null }, { claim_expires_at: { $lt: nowUtc } }],
    },
    { $set: { status: "IN_REVIEW", claimed_by: adminId, claim_expires_at: in15Min } },
    { sort: { priority_rank: 1, created_at: 1 }, returnDocument: "after" }
  );
  ```
- **ACID Multi-Document Transaction + Outbox (e.g., Permanent NID Ban):**
  Inside `session.withTransaction(...)`: (1) update `users.status = "BANNED"`, (2) insert into `banned_nid_hashes`, (3) update `listings` to `REMOVED_BY_ADMIN`, (4) update `chat_threads` to `LOCKED_MODERATION`, (5) insert `audit_logs` entry, and (6) insert `outbox_events` (`REVOKE_USER_SESSIONS`, `SEND_SMS_N12`, `NOTIFY_CHAT_LOCK_N09`). If any step fails, MongoDB rolls back all 6 writes cleanly.

---

## 5. Real-Time Chat & Media Processing Pipeline

### 5.1 Real-Time Chat (Socket.IO on Express)
1. **Handshake Auth:** Client connects via WSS with session cookie/token. Express verifies JWT + checks Redis `user_status` cache (`status == VERIFIED`).
2. **Room Authorization (IDOR Check):** Joining `thread:<id>` verifies `auth.user_id IN [buyer_id, seller_id]`.
3. **Message Flow:** Message sent via REST (`POST /api/chats/:id/messages`) or WS ack -> validated (`1–1000` trimmed chars, plain text, rate limit `<= 10/min`, `Listing.status == ACTIVE`, `ChatThread.status == ACTIVE`) -> persisted to MongoDB -> broadcast via Socket.IO room -> `N-08` push queued *only if* recipient is not actively focused in `thread:<id>`.
4. **Instant Kill on Ban/Suspension:** Outbox worker writes user ID to Redis revocation cache and emits `io.in("user:" + userId).disconnectSockets(true)` so banned users lose chat access immediately.
5. **Reconnect Sync:** On socket reconnect or app resume, client calls `GET /api/chats/:id/sync?since=<last_msg_id>` to retrieve missed messages and updated lock banners.

### 5.2 Media Pipeline (Dual-Bucket Design + EXIF Stripping)
- **Bucket 1 — Public Listing Media (Cloudflare R2 / S3 + CDN):**
  - Server receives individual photo upload -> validates magic bytes via `file-type` (`JPEG/PNG/WebP`), size (`<= 5MB`), and resolution (`>= 600x600px`) inside an isolated worker -> **`sharp` strips all EXIF/GPS metadata** and generates optimized WebP full + thumbnail variants -> stores under `temp/` prefix (24h bucket lifecycle auto-purge) -> promoted to `listings/<id>/` on commit.
- **Bucket 2 — Private Sensitive Media (KMS-Encrypted Private Bucket):**
  - Stores KYC NID front/back, the live-challenge video, the retained evidence pack (NID front + one still frame), and appeal evidence. **Never publicly accessible.**
  - Admin review (D.2 / D.6) generates **60-second pre-signed GET URLs** and records an immutable `KYC_RECORD_VIEWED` audit log on every generation.

---

## 6. Background Jobs, Outbox & Scheduled Workers (BullMQ + Redis)

Running **BullMQ** inside the same Express codebase (can run in-process for MVP, or as a separate worker container from the same repo at scale) cleanly handles every asynchronous flow in `PRD.md`:

| Worker / Cron Job | Trigger / Schedule | Responsibility |
| :--- | :--- | :--- |
| `outbox-dispatcher` | Polls every `2s` (or Change Stream) | Reads `PENDING` `outbox_events` and dispatches SMS, FCM Push, Redis session revocation, and Socket.IO disconnects with retries. |
| `listing-auto-check` | On `POST/PUT /listings` (`PENDING_CHECK`) | Runs prohibited-keyword, duplicate-hash, and image-safety checks with **15s timeout SLA + 2 retries**; fails safe to `FLAGGED_REVIEW` on timeout. |
| `listing-expiry-cron` | Hourly (UTC) | Sends Day-27 warning (`N-06`); transitions `ACTIVE` listings with `expires_at <= now_utc` to `EXPIRED` and locks chats (`N-09`). |
| `suspension-expiry-cron` | Every `15m` (UTC) | Finds `SUSPENDED` users with `suspended_until <= now_utc`; reinstates `VERIFIED`, restores non-expired `HIDDEN_SUSPENSION` ads to `ACTIVE` (expired -> `EXPIRED`), unlocks chats, sends `N-18`. |
| `sla-watchdog-cron` | Every `10m` (UTC) | Checks open `KYC_PENDING_MANUAL` & `moderation_cases`: alerts at **75% SLA** and auto-escalates to Super Admin at **100% SLA breach** (`N-14`). |
| `kyc-retention-purge-cron` | Daily (UTC) | Deletes raw NID/selfie objects from Private Bucket whose `retention_purge_at <= now_utc` (7d after rejection; 30d after approval; 90d for fraud/ban appeals) while keeping `nid_hash`. |
| `temp-media-cleanup` | Cloud bucket lifecycle (`24h`) | Auto-purges orphaned `temp/` uploads never linked to a committed listing or appeal. |
| `chat-keyword-scan` | On each saved message (async, BullMQ) | Scans for advance-payment/scam keywords (Bangla, English and Banglish lists); writes `fraud_signals`; never blocks delivery. |
| `phash-ioc-check` | On listing publish/edit | Computes photo pHash, matches cross-seller duplicates, checks IMEI hash against active listings and the reported-stolen list. |
| `ban-proposal-expiry` | Every `15m` | Expires unapproved four-eyes ban proposals after 24h. |
| `step-up-escalator` | Every `15m` | Flags `POSSIBLE_TAKEOVER` accounts and hides listings after failed step-ups. |
| `failed-kyc-purge` | Daily | Purges images of rejected/abandoned KYC attempts after 7 days. |
| `fee-overdue-cron` | Daily (UTC) | Marks `PENDING` `seller_fee_invoices` past `due_at` as `OVERDUE`, updates seller billing gate, and dispatches `N-24` reminders (48h pre-due & on overdue). |
| `gateway-reconcile-cron` | Every `30m` | Re-queries the payment gateway for `PENDING`/`OVERDUE` invoices so missed or late IPN webhooks cannot leave a paid invoice open; duplicate payments become credits. |
| `slot-reconcile-cron` | Daily (UTC) | Recomputes `users.active_slot_count` as `count(listings where slot_held)` and corrects drift (writes a `fraud_signals`/metric entry when it fixes one). |
| `buyer-sale-prompt` | On seller delete / expiry of a listing with two-sided chats | Sends `N-25` to those buyers; expires prompts after 7 days; first `Yes` creates the invoice via transaction T15. |
| `kyc-field-purge` | Daily (UTC) | Nulls `typed_fields_encrypted` / `admin_confirmed_fields_encrypted` on submissions whose files were purged; purges evidence packs per the retention table (13.4). |
| `message-hold-sync` | On case open/close | Sets or clears `messages.expire_at` holds for threads attached to open cases, appeals or legal requests. |

---

## 7. Security, Privacy & Observability Architecture

- **NID Hashing (`SEC-01`, Revision 2):** `nid_hash` is computed with Google Cloud KMS `MacSign` (HMAC-SHA256 key) so the key never leaves KMS; rotation uses dual-version lookup, and no plaintext NID is retained for banned or deleted records (an encrypted NID reference stays on active accounts only, for legal export, and is nulled on deletion). Formula: `nid_hash = HMAC-SHA256(kms_key_v1, normalized_nid)` after Bangla digit normalization (`০-৯` -> `0-9`) and regex validation (`10|13|17` digits). The HMAC key lives only in Google Cloud KMS—never in code or `.env` files in production. Old key versions stay available for verification, so banned hashes keep matching after a rotation (dual-version lookup).
- **Anti-SMS-Pumping (`SEC-02`):** Redis sliding-window counters enforce per-phone (`3/10m`, `6/day`), per-IP (`10/10m`), and per-device caps + Cloudflare Turnstile / CAPTCHA challenge on suspicious bursts.
- **Idempotency Middleware (`EXC-03`):** `POST` endpoints (`Send OTP`, `Publish Ad`, `Submit Report`, `Issue Ban`) read `Idempotency-Key` header, cache status+response in Redis (`5m` TTL), and return cached result on double-tap retries.
- **Audit Log Immutability (`D.8`):** Application connects with a MongoDB role permitting `insert` and `find` on `audit_logs` (no `update`/`delete`).
- **Structured Logging & Metrics:** Pino JSON logger (auto-redacting `phone_number`, `nid`, `otp`, `Authorization`, `Cookie` headers) + Sentry for error tracking + basic KPI event hooks (OTP -> Consent -> KYC -> Post Ad -> Chat funnel).

---

## 8. Recommended Approaches: API Authentication & Supporting Services

Below is a candid breakdown of the **recommended approach vs. alternatives** for API authentication and each supporting service based on `PRD.md` requirements so we can review and lock them in.

### 8.1 API Authentication (Critical Choice)

`PRD.md` requires: (a) fast OTP login for everyday mobile/web users, (b) **instant revocation** on Suspension/Ban/Logout (`SEC-03`), (c) **restricted appeal-only sessions** for `BANNED` users (`EC-02`), (d) **TOTP 2FA + 30-min idle timeout + CSRF protection** for the Admin Portal (`D.1`), and (e) **WebSocket authentication** for chat (`B.3`).

| Option | How It Works | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Option A (Recommended): Short-Lived Access JWT (`10m`) + Rotating Refresh Token in `HttpOnly; Secure; SameSite=Lax` Cookies + Redis Revocation Cache** | Express issues `access_token` (10m) & `refresh_token` (30d, rotated on use) via `HttpOnly` cookies (set by `api.bechakena.com`). Middleware validates JWT signature + checks Redis `user_status:{id}` (`O(1)` <1ms) on writes/WS. JWT payload carries `role`, `status`, and `scope` (`FULL` \| `SUSPENDED_READONLY` \| `APPEAL_ONLY`). Admin Portal uses a separate cookie name (`__Host-admin_sid`) with `SameSite=Strict`, `30m` sliding idle timeout, and CSRF token. | - XSS cannot steal tokens (`HttpOnly`).<br>- Instant ban/suspension enforcement via Redis.<br>- Cleanly supports `APPEAL_ONLY` & `SUSPENDED_READONLY` scopes.<br>- Works seamlessly with Next.js SSR, REST, and Socket.IO.<br>- Future Android mobile app can use the exact same Express auth endpoints via `Authorization: Bearer`. | Requires Redis (which you already benefit from for OTP rate limits, idempotency, and BullMQ). | **Best Fit for Becha-Kena** |
| **Option B: Pure Stateless JWT in `localStorage`** | Access + refresh JWTs stored in browser `localStorage`, sent as `Authorization: Bearer`. | Simplest setup; no cookies/CSRF needed. | Vulnerable to XSS token theft; **cannot instantly revoke** a banned scammer's JWT until expiry (violates `SEC-03`). | **Not Recommended** |
| **Option C: Server-Side Express Sessions (`express-session` + Redis / MongoStore)** | Opaque session ID stored in `HttpOnly` cookie; full session object stored in Redis/MongoDB. | Instant revocation; super simple mental model; zero JWT complexity. | Harder to share cleanly if you later add a native Android/iOS app (mobile apps prefer Bearer JWTs over cookies); every single read request hits session store. | **Strong Runner-Up** (Great if Web-only forever, or great specifically for the **Admin Portal** while Users use Option A) |

> **Recommendation:** Use **Option A** for User APIs (future-proof for both Next.js Web/PWA and a future Android app) and **Option C (or isolated `HttpOnly` Cookie + Redis sliding 30m session + TOTP 2FA)** for the **Admin Portal** so admin sessions have guaranteed server-side 30-minute idle expiration and instant revocation.

---

### 8.2 Supporting Services Recommendations

| Service Area | Recommended Choice | Alternative(s) | Why Recommended for Becha-Kena (`PRD.md`) |
| :--- | :--- | :--- | :--- |
| **Cache, Rate-Limits & Job Queue** | **Redis (Upstash / Redis Cloud) + BullMQ** | MongoDB-only (`Agenda.js` + Mongo rate-limiter) | One managed Redis instance solves **5 PRD requirements at once**: instant JWT ban revocation (`SEC-03`), anti-SMS-pumping sliding windows (`SEC-02`), `Idempotency-Key` store (`EXC-03`), BullMQ Outbox/Cron jobs (`MF-04`, `EXC-05`), and Socket.IO scaling. |
| **Media & KYC File Storage** | **Cloudflare R2** (public listing media only; KYC and biometric files live in Google Cloud Storage per Section 12.2) | AWS S3 + CloudFront | **Zero egress fees** — classifieds apps are photo-heavy (2–6 images/ad browsed heavily), so R2 avoids unpredictable bandwidth bills while remaining 100% S3-API compatible (`@aws-sdk/client-s3`) with 60s pre-signed URLs and 24h `temp/` lifecycle rules.  |
| **Real-Time Chat** | **Socket.IO (inside Express Monolith)** | Pusher / Ably / Firebase Realtime DB | Zero per-message vendor fees, shares the exact same Express auth/RBAC/MongoDB transaction layer, and lets you execute `disconnectSockets(true)` instantly when a Super Admin bans a scammer. |
| **Search & Filtering** | **MongoDB Atlas Search** | Separate Elasticsearch / Meilisearch | Already included in MongoDB Atlas (no separate sync pipeline; index updates are near-real-time, so detail pages and chat creation re-read MongoDB, see 11.5). Supports full-text keyword search + compound filters (`category`, `city`, `area`, `price_bdt`, `condition`, `status: ACTIVE`) out of the box. |
| **SMS / OTP (Bangladesh)** | **Primary + Fallback Adapter** (e.g., **SSL Wireless** primary + **BulkSMSBD / Alpha SMS** fallback) | Single provider or Twilio only | Local BD gateways are much cheaper and deliver faster to Grameenphone/Robi/Banglalink than international routes; dual-provider failover directly satisfies `EH-01`. |
| **Push Notifications** | **Firebase Cloud Messaging (FCM)** + MongoDB `notifications` Inbox | OneSignal | Free, reliable on Android Chrome PWA and native Android, and easy to integrate from Express Outbox worker. |
| **KYC / NID Verification** | **Adapter Pattern (`KycProvider`)**: **Manual review only** (no paid KYC API; the `KycProvider` interface is kept so Porichoy or a vendor can be added later; see Section 13) | Fully manual KYC at launch | All submissions go to manual review (Flow D.2). The interface lets Porichoy or a vendor be added later as pre-review signals without changing flows. |
| **Deployment Topology (MVP)** | **Next.js on Vercel (or Cloud Run)** + **Express API and workers on Google Cloud Run (`asia-south1`)** + **MongoDB Atlas on GCP (`asia-south1`)** | Kubernetes / AWS ECS | Co-locating the API, workers, Atlas and the KYC bucket in one GCP region lets the services use Workload Identity (no long-lived cross-cloud keys) and keeps latency low for Bangladesh; confirm the region with latency tests (`asia-southeast1` is the alternative). |

---

## 9. (Removed)

The original open questions were all answered; see Section 10. The Porichoy/eKYC question no longer applies (Section 13).

---

## 10. Finalized Decisions (Adopted Recommendations)

| # | Decision | Adopted Choice | Status |
| :--- | :--- | :--- | :--- |
| 1 | API authentication | Users: short-lived access JWT + rotating `HttpOnly` refresh cookie + Redis status cache. Admins: isolated server-side Redis session, `SameSite=Strict`, 30m sliding idle, CSRF, TOTP. | Adopted |
| 2 | Redis | Managed Redis for revocation, rate limits, idempotency, BullMQ and Socket.IO adapter. | Adopted |
| 3 | Object storage | Hybrid: Cloudflare R2 for public listing media; **Google Cloud Storage** private bucket with customer-managed keys (Cloud KMS) for KYC, biometrics and appeal evidence. | Decided |
| 4 | Admin portal | Separate subdomain `admin.bechakena.com` with its own deployment, stricter cookies, WAF rules and IP allowlist. | Adopted |
| 5 | Chat | Self-hosted Socket.IO on Express with Redis adapter. | Adopted |
| 6 | KYC capture | One capture flow for all platforms (typed details, NID front/back, live-challenge video with one-time code); no auto-approve anywhere. | Decided (Revision 4) |
| 7 | KYC integration | **None in MVP.** Manual review by Support Admins; Porichoy/vendor deferred (costs per call). | Decided (Revision 4) |
| 8 | Stolen-goods controls | Hashed IMEI + cross-seller pHash + reported-stolen list in MVP. | Adopted |
| 9 | Data residency | Biometric/NID data is stored on Google Cloud in a dedicated project (region in Section 12). Legal sign-off on cross-border storage still recommended. | Decided |
| 10 | Four-eyes | Required for permanent bans and ban overturns (two different Super Admins). | Adopted |
| 11 | Chat state model | Lock flags with derived effective status. | Adopted |
| 12 | KYC cost funding | **Flat fee per sold ad** billed to the seller on *Mark as Sold* (7-day invoice settled via local BD gateway such as SSLCommerz / bKash Merchant; no buyer-seller escrow). | Decided (Revision 5) |
| 13 | Staffing and policy | At least 2 Super Admins, on-call for `HIGH` SLA; strike ladder and 90-day appeal window confirmed. | Confirmed |

---

## 11. Revision 2 Additions

### 11.1 New and Changed Collections
| Collection | Purpose | Key Fields / Indexes |
| :--- | :--- | :--- |
| `admin_users` | Separate identity store for admins (never mixed with `users`). | `email` (unique), `role`, `password_hash` (argon2id), `totp_secret_encrypted`, `backup_codes_hash[]`, `status`, `linked_user_id` (for recusal). |
| `reports` | One document per individual report (replaces unbounded embedded array). | `case_id`, `reporter_id`, `reason`, `note`, `bad_faith`; index `(reporter_id, target_id, created_at)` for 24h duplicate check. |
| `strikes` | Strike ladder state. | `user_id`, `nid_hash` (retained 12 months after deletion), `reason`, `case_id`, `expires_at`. |
| `consents` | Versioned consent proof. | `user_id`, `doc_type`, `version`, `timestamp_utc`, `ip`, `device_id`. |
| `devices` | Device trust and fraud signals. | `user_id`, `fingerprint_hash`, `first_seen`, `trusted`. |
| `fraud_signals` | Output of keyword scan, device/IP clustering, re-registration alerts. | `type`, `subject_id`, `score`, `created_at`. |
| `kyc_attempts` | Retry limits and cost control. | `user_id`, `device_id`, `ip`, `outcome`, `review_minutes`, `created_at`. |
| `listing_revisions` | Immutable edit history. | `listing_id`, `changed_fields`, `before`, `after`, `created_at`. |
| `listing_imei` | Hashed IMEI registry. | `imei_hash` (indexed), `listing_id`, `seller_id`, `last4`. |
| `stolen_imei_reports` | Victim-reported stolen devices. | `imei_hash`, `reporter_id`, `status`. |
| `photo_hashes` | pHash index for cross-seller duplicates. | `phash`, `listing_id`, `seller_id` (indexed for Hamming search via bucketed prefix). |
| `enforcement_proposals` | Four-eyes workflow. | `type` (`PERMANENT_BAN`, `BAN_OVERTURN`), `proposer_id`, `approver_id`, `expires_at`, `status`. |
| `nid_disputes` | Identity-theft claims (A.8/D.11). | `claimant_user_id`, `nid_hash`, `status`, `decision`, `decided_by`. |
| `legal_requests` | Law-enforcement disclosure log (D.10). | `authority`, `case_ref`, `scope`, `approvals[]`, `disclosure_receipt`. |
| `locations` | City/Area taxonomy. | `city`, `area`, `active`. |
| `seller_fee_invoices` | Flat fee per sold ad billing (Section 13.7). | `seller_id`, `listing_id`, `amount_bdt`, `status` (`PENDING`/`PAID`/`VOIDED`/`OVERDUE`), `gateway_tx_id`, `due_at`, `paid_at`; unique partial index on `listing_id` where `status IN (PENDING, PAID)`; index `(seller_id, status)`. |
| `seller_fee_credits` | 1-ad credits from paid invoices when *Undo Sold* is used within 24h, and from duplicate payments. | `seller_id`, `source_invoice_id`, `status` (`AVAILABLE`/`APPLIED`), `applied_listing_id`. |
| `sessions` | Durable refresh-token and revocation state (MongoDB is authoritative; Redis is a cache). | `user_id`, `refresh_hash` (unique), `family_id`, `device_id`, `scope`, `revoked_at`, `expires_at` (TTL), `last_used_at`. |
| `app_config` | Launch configuration (flat fee, caps, TTLs). | `key` (unique), `value`, `updated_by`, `updated_at`; `flat_fee_bdt` has no default and blocks `Mark as Sold` until set. |
| `sale_confirmations` | Buyer-confirmed sale prompts and answers (Flow C.2). | `listing_id`, `buyer_id`, `seller_id`, `status`, `prompted_at`, `answered_at`, `dispute_until`; unique `(listing_id, buyer_id)`. |

### 11.2 Derived Chat State
- Store only `lock_flags[]` on `chat_threads`. A pure function `deriveChatState(flags)` returns `LOCKED_MODERATION` > `BLOCKED` > `READ_ONLY_LISTING_CLOSED` > `ACTIVE`.
- Listing close, block/unblock, suspension and renewal each add or remove one flag only. Suspension lift cannot override a block, and unblock cannot reopen a sold listing.
- Closing a listing with many chats updates flags with `updateMany` on `(listing_id)` inside the same transaction as the listing change.

### 11.3 KYC Subsystem
- The `kyc` module exposes a single `KycProvider` interface with one implementation, `ManualReviewProvider` (see Section 13). Porichoy, OCR or face-match providers are **not built** in the MVP; the interface only keeps the option open.
- KYC PII (images, video, typed fields) sits in the Google Cloud private store (Section 12.2) behind the `kyc` module's service boundary, so it can be relocated without touching listings/chat.
- Device step-up (A.7) re-runs manual KYC and approves only if the admin-confirmed NID hash equals the account's `nid_hash`; no face templates are stored (the evidence pack is used only for disputes and ban appeals).
- Anti-enumeration: all duplicate/banned/invalid-NID outcomes return a uniform user-facing message; the distinction is internal only. KYC endpoints are throttled per device and per IP across accounts, and `lifetime_kyc_attempts` and the rejection caps bound reviewer workload.

### 11.4 Device Trust and Step-Up
- Login on an unknown `fingerprint_hash` **after 30+ days idle** (or with a risk flag) issues a JWT with scope `STEPUP_PENDING` (read-only; chat and posting locked). Passing the manual A.7 re-verification adds the device to `trusted_device_ids` and upgrades scope to `FULL`. Other new-device logins with a valid OTP are trusted immediately and trigger `N-21`.
- Failed step-ups flag `POSSIBLE_TAKEOVER`, enqueue listing hide (`HIDDEN_SUSPENSION`, reason `TAKEOVER_CHECK`), and notify trusted devices via `N-21`.
- Recycled-SIM reset (D.11) sets `phone_released_at` on the old row so the partial unique index frees the number.

### 11.5 Listing Integrity
- **Atomic slot reservation:** publish runs in a transaction that does `findOneAndUpdate({_id: userId, active_slot_count: {$lt: 5}}, {$inc: {active_slot_count: 1}})`; every listing carries `slot_held`; a single `ListingService.transition()` flips `slot_held` and `$inc`s the counter in the same transaction for every status change (held in `PENDING_CHECK`, `FLAGGED_REVIEW`, `ACTIVE`, `HIDDEN_SUSPENSION`; released on `REJECTED`, `SOLD`, `EXPIRED`, `DELETED_BY_SELLER`, `REMOVED_BY_ADMIN`). Reinstatement re-reserves a slot or returns the listing as `EXPIRED`. `slot-reconcile-cron` corrects drift. This closes the check-then-insert race.
- **Edit locks:** after the first chat, the service rejects changes to category, brand/model, IMEI and condition; price/description/photo edits append `listing_revisions`, enqueue `N-20`, and the chat keeps `listing_snapshot`.
- **Sold Undo:** `SOLD` stores `sold_at` and optional `sold_to_user_id`; Undo is allowed for 24h if a slot is free and `expires_at > now`.
- **Search consistency:** Atlas Search can lag, so listing detail and chat creation always re-read status from MongoDB; an admin removal also writes a short-lived Redis `listing_blocked:{id}` key checked by the feed API.

### 11.6 Admin Controls
- Permanent ban and ban overturn use `enforcement_proposals`: proposer != approver, 24h expiry, executed by the service only after the second approval. At least 2 active Super Admins are required (health check alerts otherwise).
- Manual KYC approvals are sampled (>=5%) into a second-review queue; per-admin approval-rate anomalies raise `fraud_signals`.
- Chat transcript views go through `GET /admin/cases/:id/chat` which checks the case link and writes `CHAT_VIEWED`; there is no search or export endpoint over messages.
- Legal disclosures (D.10) require two Super Admins plus a legal approver; exports are encrypted, watermarked and time-limited, and every field access writes `LEGAL_DISCLOSURE`.

### 11.7 Reliability and Failure Behavior
- **Redis down:** write endpoints and WebSocket handshakes **fail closed** (`503`) because ban revocation is cached in Redis; the authoritative state is durable in MongoDB (`users.status`, `sessions.revoked_at`), and on a cache miss or Redis flush the API reads MongoDB and repopulates, so a Redis restart can never re-enable a banned user; public read endpoints fall back to MongoDB with rate limits tightened at the edge.
- **Outbox:** at-least-once delivery. Every event has a unique `event_id`; consumers store processed IDs (SMS, push, socket kick are idempotent) to prevent duplicate SMS.
- **Workers:** image processing (`sharp`) and pHash run in a **separate worker process** from the API so the event loop is never blocked; crons are BullMQ repeatable jobs with unique keys and idempotent handlers.
- **Transactions:** all multi-entity mutations (ban, suspension, sold, delete, slot changes) use MongoDB transactions with the outbox insert in the same transaction.

### 11.8 Edge Security, Compliance and Operations
- **Edge:** Cloudflare in front of web, API and admin with WAF, bot management, per-route rate limits, anti-scraping limits on public listing endpoints, and stricter rules for `admin.` (IP allowlist/VPN, Access policy).
- **Public data minimization:** anonymous responses expose only verified first name, badge and area.
- **Compliance:** data residency per Decision 9 (Google Cloud), versioned consent records, retention schedule (failed KYC 7 days, approved KYC 30 days, appeal/fraud evidence 90 days, enforcement history 12 months keyed to `nid_hash`), data export on request.
- **Environments and delivery:** `dev` / `staging` / `prod` isolated Atlas projects, secrets in a managed secret store (no `.env` in prod), CI running lint, unit, integration (Mongo replica set in Docker) and security scans, blue/green or rolling deploys with migrations that are backward compatible.
- **Backups and DR:** Atlas continuous backup with point-in-time restore, quarterly restore drills, R2/S3 versioning on private buckets, documented RPO 15 min / RTO 4 h targets.
- **Observability and SLOs:** Pino logs with PII redaction, Sentry, metrics and alerts for API p95 latency, OTP delivery success, KYC queue age and reviewer throughput, outbox lag, queue depth, SLA watchdog breaches, and KYC cost per verified user.
- **Testing strategy:** state-machine unit tests for User/Listing/Case/Chat flags, concurrency tests (slot reservation, queue claims, double publish), and end-to-end tests for each PRD flow in the QA checklist.

---

## 12. Revision 3: Owner Decisions Applied

> **Supersession:** Wherever earlier sections mention AWS KMS, "AWS/GCP KMS", an S3 private bucket, a "vendor" web-capture SDK, or an e-KYC vendor, Section 12 takes precedence. Public listing media stays on Cloudflare R2.

### 12.1 (Removed)

The Porichoy/vendor KYC pipeline was dropped in Revision 4; see Section 13.

### 12.2 Google Cloud Footprint for Biometric / NID Data
- **Dedicated GCP project** (`becha-kyc`) separate from marketplace infrastructure; IAM limited to the `kyc` service account via Workload Identity; no human access to buckets except break-glass with audit.
- **Storage:** private Cloud Storage bucket, uniform bucket-level access, **customer-managed encryption keys (CMEK)** in Cloud KMS, versioning off for raw captures, lifecycle rules matching retention (failed KYC 7 days, NID back and video 30 days after approval, evidence pack until account closure, appeal/fraud evidence 90 days). No face templates are stored; the evidence pack (NID front + one still frame) is kept as encrypted objects for dispute and ban-appeal comparison.
- **Access:** V4 signed URLs with 60-second expiry for admin review, each issuance writing `KYC_RECORD_VIEWED`; Cloud Audit Logs (Data Access) enabled and exported to a write-once log bucket.
- **Keys:** Cloud KMS HMAC key for `nid_hash` (`MacSign`/`MacVerify`) with versioned rotation; separate key ring for CMEK; Secret Manager for Porichoy credentials.
- **Region:** recommended `asia-south1` (Mumbai) as the nearest Google Cloud region to Bangladesh, with `asia-southeast1` (Singapore) as the alternative. Final choice and the cross-border legal sign-off are an action item for the owner and counsel.
- **Hosting (adopted, Revision 6):** run the Express API, workers and Atlas cluster in the same GCP region (Cloud Run + MongoDB Atlas on GCP) so the `kyc` module reaches Cloud KMS and Cloud Storage over Google's network without cross-cloud credentials. Next.js can remain on Vercel or move to Cloud Run.
- **Optional hardening:** VPC Service Controls around the KYC project, and an org policy denying public buckets.

### 12.3 Cost and Commission Funding
- `kyc_attempts.review_minutes` records reviewer time per decision so cost per verified user is measurable.
- KPI: KYC cost per verified user vs. commission revenue per verified user; alert when the ratio degrades.
- The commission model is the flat fee per sold ad (Section 13.7); buyer-to-seller item payments remain out of scope. The amount lives in `app_config`.
- Cost controls: one active submission, 3 rejections per 30 days, lifetime cap of 6, and per-device/IP throttles.

### 12.4 Confirmed Operations Policy
- **Staffing:** a health check alerts when fewer than 2 active Super Admins exist; four-eyes workflows cannot be completed otherwise. `HIGH` SLA breach alerts (`N-14`) route to an on-call rotation (Slack plus paging tool).
- **Strike ladder and appeals:** `strikes` implements the D.4a thresholds; `appeals.filed_at` is validated server-side against the 90-day window from the enforcement timestamp.

---

## 13. Revision 4: Fully Manual KYC (Supersedes 12.1 and the Porichoy/Face-Match Parts of 12.3)

> **Decision:** All identity verification is performed by Support Admins. There is no Porichoy/EC integration, no third-party e-KYC vendor, no server-side OCR, no automated face match or liveness scoring, and no auto-approval. Google Cloud storage and Cloud KMS from Section 12.2 remain in use (the HMAC key for `nid_hash`, the private bucket, and signed URLs). Wherever Sections 3, 8, 10, 11 and 12 describe Porichoy, Vision/Document AI, face models, Play Integrity gating or auto-verified retention, Section 13 takes precedence.

### 13.1 Capture and Submission
- **Same flow on every platform** (Next.js web, Android, iOS): consent record, typed Name/NID/DOB (with optional free on-device OCR pre-fill, e.g., ML Kit on Android or a browser WASM OCR, never sent to a paid service), NID front/back photos, and a **3-5 second live-challenge video** that includes the physical card, a head turn, and a spoken one-time code.
- **Challenge code:** 4 digits generated server-side, bound to the user and device, valid 5 minutes (`challenge_expires_at`), single use. Reuse or expiry rejects the submission.
- **Uploads:** direct to Express (or pre-signed temp URLs), per-file retry, magic-byte MIME check, size caps (photos 5 MB, video 15 MB, max 5 s), then moved to the private Google Cloud bucket. EXIF stripping applies to still images.
- **Server pre-checks (free):** format regex, Bangla digit normalization, `18 <= age <= 120` in `Asia/Dhaka`, 17-digit year-prefix rule (to be confirmed against NID documentation), `nid_hash = MacSign(kms_key, normalized_nid)` against `users` and `banned_nid_hashes`. A match only writes a flag; the user always sees the same "Submitted for review" screen (anti-enumeration).
- **Caps (reviewer workload):** one active submission; 3 rejections per 30 days; lifetime 6 rejections; `SUSPECTED_FORGERY` counts as 3; recapture requests (max 2, 7-day window) are not rejections. Implemented on `kyc_attempts` and `users.lifetime_kyc_attempts`.
- **State:** `users.status = KYC_PENDING_MANUAL` while a submission is `PENDING`; users may create `DRAFT` listings, but publish and chat endpoints require `VERIFIED`. The original intent (`POST_AD` or `MESSAGE_SELLER:<id>`) is stored server-side for 7 days.

### 13.2 Review Workflow (D.2)
- **Queue:** `kyc_submissions` ordered by `(status, created_at)`; claim with atomic `findOneAndUpdate` (15-minute lock), excluding submissions linked to the admin's own account or NID hash (recusal). `STEP_UP`, `MIGRATION` and `DISPUTE` types carry their own queue filters and permissions (`DISPUTE` is Super Admin only).
- **Reviewer UI controls:** side-by-side viewer with zoom, video playback, silent flag banners, the issued challenge code, a watermark containing the admin ID and timestamp, downloads disabled, and 60-second signed URLs (each issuance writes `KYC_RECORD_VIEWED`).
- **Mandatory checklist** (server enforces all boxes before Approve): genuine-looking card, same physical card in photos and video, face matches card photo, spoken code matches, typed fields match card (admin-confirmed values saved), age >= 18, 17-digit year prefix consistent.
- **Approval transaction:** recompute `nid_hash` from the admin-confirmed number; re-check `banned_nid_hashes` (hit blocks approval and escalates to Super Admin) and active `users.nid_hash` (hit rejects with `NID_UNAVAILABLE`); then in one MongoDB transaction set `users.status = VERIFIED`, `verified_at`, `nid_hash`, write `audit_logs`, and insert `outbox_events` (`N-02`).
- **Other outcomes:** `Reject` (structured reason, `N-03`), `Request Recapture` (reason code `RECAPTURE_REQUIRED`), `Suspected Forgery` (escalate to Super Admin, fraud signal).
- **Quality control:** random >=5% second review by a different admin (owner may raise this, e.g., 20% for the first 90 days), per-admin approval-rate and disagreement anomaly alerts in `fraud_signals`, and SLA watchdog (alert at 18h, escalate at 24h).

### 13.3 Step-Up, Migration and Disputes Without Stored Biometrics
- Step-up (A.7), lost-SIM migration (A.5/D.11) and NID disputes (A.8) all submit a fresh KYC package. Approval compares the **admin-confirmed NID hash** with the account's stored `nid_hash` (or with the disputed hash for A.8). No face templates are retained; the evidence pack (NID front + one still frame) is kept only to resolve disputes and ban appeals (13.4).
- Mismatch sets `POSSIBLE_TAKEOVER` (hide listings with reason `TAKEOVER_CHECK`, notify trusted devices) and offers the D.11 recycled-SIM path.

### 13.4 Storage and Retention (Google Cloud)
| Object | Retention | Purge |
| :--- | :--- | :--- |
| NID back and video of an approved submission | 30 days after approval (covers the 14-day second-review window) | `kyc-retention-purge-cron` |
| Evidence pack (NID front + one still frame) of an approved user | Until account deletion (immediately, unless a case/appeal/dispute is open) or 90 days after the ban appeal window closes | `kyc-field-purge` |
| Typed and admin-confirmed NID/name/DOB fields in `kyc_submissions` | Nulled when that submission's files are purged | `kyc-field-purge` |
| Files of a rejected or abandoned submission | 7 days | `failed-kyc-purge` |
| Fraud/ban evidence and dispute files | 90 days (appeal window) | `kyc-retention-purge-cron` |
| `nid_hash`, flags, decisions, audit logs | Per policy (hash for the account lifetime; banned hashes permanent; enforcement history 12 months after deletion) | n/a |
- Bucket, CMEK keys, signed URLs, audit logging and region follow Section 12.2. The earlier `face_template_ref_encrypted` field is removed.

### 13.5 Cost, Capacity and Metrics
- **Cost model:** no per-verification API fees. Costs are reviewer labor, Google Cloud storage/KMS (small), and SMS. `kyc_attempts.review_minutes` records reviewer time; the KPI is reviewer minutes and cost per verified user against commission revenue per verified user (funded via the flat fee per sold ad, Section 13.7).
- **Capacity planning:** reviewers needed ~ (daily submissions x average review minutes) / productive minutes per reviewer; example 200 x 4 = 800 min, about 2 full-time reviewers, plus second-review sampling and recapture rework. At least 2 Super Admins are still required (four-eyes).
- **Metrics and alerts:** queue length and oldest age, median time to decision, rejection and recapture rates, forgery escalations, per-admin approval rate, second-review disagreement rate, and SLA breaches.
- **Conversion mitigation:** users browse and draft while pending; faster SLA targets (e.g., 90% within 4 business hours) are an owner decision.

### 13.6 Future Upgrade Path
- `KycProvider` lets Porichoy (NID validity and reference photo) and later a face-match/liveness provider be added as pre-review signals, shifting reviewers from full checks to exception handling, without changing user flows or statuses. Revisit when verification volume or forged-ID incidents justify the per-call cost.
- **Residual risk accepted for MVP:** with no EC lookup, a high-quality forged or borrowed NID can pass human review. Defenses are the live-challenge checklist, year/DOB consistency rule, HMAC duplicate and banned checks, second-review sampling, anomaly alerts, user reports, and bans on forgery.

### 13.7 Flat-Fee Billing per Sold Ad (Revision 5)
- **Scope Boundary:** Billing handles **platform-to-seller fee invoices only**. Buyer-to-seller item payments and escrow remain strictly out of scope.
- **Module & Adapter:** `billing` service inside the Express monolith (`BillingService` + `PaymentGatewayAdapter` for SSLCommerz / bKash Merchant).
- **Invoice Creation (Atomic with *Mark as Sold*):** Inside the `Mark as Sold` MongoDB transaction, if the seller has an `AVAILABLE` record in `seller_fee_credits`, apply it automatically (`status = PAID`, `amount_bdt = 0`); otherwise insert one `seller_fee_invoices` document (`status = PENDING`, `amount_bdt = configured_flat_fee`, `due_at = now_utc + 7 days`) and emit `N-24` via Outbox.
- **Payment Webhook:** `POST /api/webhooks/payments/:provider` verifies gateway HMAC/IPN signature, checks `gateway_tx_id` idempotency, transitions `PENDING`/`OVERDUE` -> `PAID` atomically, and lifts any posting/renewal block immediately.
- **Undo Sold (24h Window):** Atomically sets `PENDING` invoice -> `VOIDED`; if already `PAID`, issues one `AVAILABLE` `seller_fee_credits` record instead of cash refund.
- **Enforcement & Anti-Evasion:**
  - `ListingService.publish()` and `renew()` check for zero `OVERDUE` invoices before reserving a slot.
  - `AccountService.delete()` blocks deletion while any `PENDING` or `OVERDUE` invoice exists.
  - Deleting or expiring a listing that had active buyer chats increments a seller fee-evasion counter and writes a `FEE_EVASION_SUSPECTED` entry to `fraud_signals` when thresholds are crossed.

---

## 14. Revision 6: Corrections and Hardening

### 14.1 Data Rules Adopted
- **Partial unique indexes use boolean flags**, because MongoDB partial indexes do not support `$ne`: `users.phone_active`, `users.nid_active`, `moderation_cases.is_open`, `kyc_submissions.is_open`, `seller_fee_invoices.is_live`. The service sets and clears these flags inside the same transaction as the status change. `gateway_tx_id` uses a partial index on `$type: "string"` (never `sparse` on a nullable field).
- **Validators allow drafts:** the `listings` `$jsonSchema` applies only when `status != DRAFT` (`$or: [{status: "DRAFT"}, {$jsonSchema: ...}]`); numeric bounds use `bsonType: "number"` with `multipleOf: 1` so Mongoose doubles are accepted.
- **New collections:** `sessions`, `app_config`, `sale_confirmations` (11.1). Full field and index lists are in [database.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/database.md).
- **Missing fields added:** `users.pending_intent`, `users.last_login_at`, `users.risk_flags[]`, `listings.hidden_reason`, `listings.slot_held`, `listings.sale_source`.

### 14.2 Sessions and Revocation (Durable)
- Refresh tokens are stored hashed in `sessions` (MongoDB). Rotation, logout, suspension, ban and deletion set `revoked_at`. Redis holds `user_status:{id}` and a revoked-JWT cache only as a **cache**; on a miss the API reads `users.status` and `sessions` and repopulates it. Admin sessions are Redis-only (a Redis flush forces a fresh login, which is the safe direction).

### 14.3 Synchronous OTP and Alert Channels
- OTP SMS (`N-01`) bypasses the outbox: `AuthService` calls `NotificationService.sendOtpSync()`, which tries the primary gateway, then the fallback, and returns the result to the caller so the user sees success or failure at once and quota is consumed only on success. All other SMS, push and in-app messages go through the outbox.
- Admin alerts (`N-14`, `N-19`) go to an **Admin Alert Channel** (email, Slack and paging tool), a distinct external entity in the DFD (`E9`).

### 14.4 Slot Accounting, Billing Hardening and Buyer-Confirmed Sales
- Slot rules and the daily reconciliation job are in 11.5 and Section 6.
- Invoices have a unique sequential `invoice_number`, `vat_bdt` and `total_bdt` (rates configured in `app_config`, confirmed with an accountant); duplicate payments create `seller_fee_credits`; `gateway-reconcile-cron` re-checks open invoices with the gateway.
- The flat fee amount is read from `app_config.flat_fee_bdt`; `Mark as Sold` and buyer confirmations are disabled while it is unset.
- Buyer-confirmed sales (PRD Flow C.2): deleting or expiring a listing with two-sided chats creates `sale_confirmations` prompts (`N-25`). The first `Yes` runs transaction T15 (sets `sale_source = BUYER_CONFIRMED`, creates the invoice, sends `N-26`). A seller dispute is an appeal of type `FEE_INVOICE` decided by a Support Admin (T16).

### 14.5 Retention
- Evidence pack, typed-field purge and chat-message retention (12 months, with holds) follow PRD Section 10 and 10.1. `messages.expire_at` carries a TTL index; `message-hold-sync` clears `expire_at` while a thread is attached to a case, appeal or legal request and restores it (+90 days) when the item closes.

### 14.6 Consistency Decisions
- `enforcement_proposals.type` is `PERMANENT_BAN | BAN_OVERTURN` only; legal disclosures are tracked in `legal_requests.approvals`.
- Fraud signals are written by `P1` (device clustering, takeover), `P2` (banned-NID re-registration), `P3` (stolen IMEI, fee evasion) and `P4` (scam keywords).
- IMEI hashing uses the same Cloud KMS HMAC key as `nid_hash` (separate key ring or labelled version), so listings call KMS during publish.
- Transactions T1–T16 are defined in database.md Section 7.
