# Becha-Kena — Full Project Build Prompt Playbook (Backend-First)

> **Source of Truth:** Every prompt in this playbook is derived from [PRD.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/PRD.md), [Architecture.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Architecture.md), [database.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/database.md), [Database-Schema.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Database-Schema.md), and [api-spec.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/api-spec.md).
>
> **Execution Order:** Execute these prompts **strictly in order** (Phase 1 → Phase 12). Because this is a **backend-first** build, complete and verify the entire Express.js + MongoDB + Redis/BullMQ backend (Phases 1–9) before building the Next.js User App and Admin Portal (Phases 10–11).

---

## How to Use This Playbook

1. **Always start a fresh AI coding session** with the **Master System Context Prompt** below, or attach the 5 spec files (`PRD.md`, `Architecture.md`, `database.md`, `Database-Schema.md`, `api-spec.md`) into the AI's context.
2. **Run one prompt per step**, verify its **Done / Acceptance Criteria** before moving to the next prompt, and commit after each phase.
3. **Never skip guardrails** (especially Manual-Only KYC, no `$ne` in MongoDB partial indexes, no `sparse: true` on `gateway_tx_id`, HMAC `MacSign` via Cloud KMS, synchronous OTP SMS, and direct media uploads to Express).

---

## Master System Context Prompt (Paste at the start of every new coding session)

```text
You are building **Becha-Kena**, a verified-only P2P electronics classifieds platform in Bangladesh (Smartphones, Laptops, Electronics).
Read and treat these 5 specification files as the single source of truth:
1. PRD.md (Flows A.1–A.8, B.1–B.4, C.1–C.3, D.1–D.11, Notifications N-01–N-26)
2. Architecture.md (Express.js TypeScript Layered Monolith + Next.js App Router + MongoDB Atlas + Redis/BullMQ + Cloudflare R2 + GCS CMEK + Cloud KMS MacSign + Socket.IO + SSLCommerz/bKash)
3. database.md (32 collections, partial unique boolean flags, 6 aggregations, 16 ACID transactions T1–T16)
4. Database-Schema.md (Exact Mongoose/MongoDB field schemas, $jsonSchema validators, and indexes)
5. api-spec.md (/api/v1 REST + Socket.IO /v1 contracts, auth tiers, headers, versioning, error envelope & error codes)

Non-Negotiable Architectural & Domain Rules:
1. **Manual-Only KYC:** There are NO automated e-KYC / Porichoy / Election Commission APIs. All KYC verification is performed by human reviewers via `IKycProvider` (`ManualReviewProvider`).
2. **Out of Scope:** No buyer-seller item payments/escrow, no managed shipping/courier logistics, no non-electronics categories. Platform billing is strictly for seller flat-fee invoices after a verified sale.
3. **MongoDB Index Rules:**
   - NEVER use `$ne` in MongoDB partial index filter expressions (Atlas rejects it). Use explicit boolean flags (`phone_active: true`, `nid_active: true`, `is_open: true`, `is_live: true`).
   - NEVER use `sparse: true` on `seller_fee_invoices.gateway_tx_id`; use `partialFilterExpression: { gateway_tx_id: { $type: "string" } }`.
4. **Security & Crypto:**
   - `nid_hmac` and `phone_hmac` MUST be computed using GCP Cloud KMS `MacSign` (HMAC-SHA256) with pepper rotation (`key_version`). Never store raw NID numbers in `users`, `kyc_submissions`, or `banned_nid_hashes`.
   - KYC images go ONLY to private GCS CMEK bucket (`becha-kyc` project) and are served only as 60s signed URLs or watermarked streams to authenticated admins.
   - Public listing photos go ONLY to Cloudflare R2 after `file-type` magic-byte check, `sharp` EXIF stripping, re-encoding, and dHash/pHash computation.
5. **Sync vs Async:**
   - OTP SMS (`sendOtpSync`) is ALWAYS synchronous during `POST /api/v1/auth/otp/request`.
   - All other notifications (`N-02`–`N-26`), webhooks, chat scans, and pHash IOC checks go through `outbox_events` → BullMQ workers.
6. **Layered Monolith Boundaries:**
   - `presentation/` (routes, controllers, Zod validators, socket handlers) → `services/` (use-cases & ACID transactions) → `domain/` (state machines, error classes) → `repositories/` (Mongoose/MongoDB) & `infrastructure/` (R2, GCS, KMS, SMS, FCM, Payment, BullMQ).
   - Controllers must NEVER import Mongoose models directly.
7. **API Conventions:**
   - Prefix: `/api/v1/...`, Socket.IO namespace: `/v1`.
   - Error envelope: `{ "error": { "code", "message", "details", "requestId", "retryable" } }`.
   - Enforce `Idempotency-Key` on all mutating POST/PATCH/DELETE endpoints (24h Redis cache + payload hash check).
```

---

## PART I — BACKEND FOUNDATION & CORE FEATURES (Express.js TypeScript Monolith)

---

### Phase 1: Project Bootstrap, Config, Versioning, Middleware & Error Framework

#### Prompt 1.1 — Initialize Backend Repository & Layered Monolith Structure
```text
Initialize the `backend/` Express.js TypeScript Layered Monolith workspace according to `Architecture.md` Section 2 & 3.

Requirements:
1. Create `backend/package.json` with TypeScript (`strict: true`), `express`, `mongoose`, `ioredis`, `bullmq`, `zod`, `socket.io`, `@socket.io/redis-adapter`, `helmet`, `cors`, `compression`, `pino`, `pino-http`, `sharp`, `file-type`, `multer`, `@aws-sdk/client-s3`, `@google-cloud/storage`, `@google-cloud/kms`, `firebase-admin`, `speakeasy` (or `otplib`), `jsonwebtoken`, `argon2`, `uuid`, and dev dependencies (`tsx`, `vitest`, `supertest`, `@types/*`, `eslint`, `prettier`).
2. Create the exact folder layout under `backend/src/`:
   - `config/` (`env.ts`, `db.ts`, `redis.ts`, `logger.ts`, `appConfig.ts`)
   - `middlewares/` (`requestId.mw.ts`, `version.mw.ts`, `auth.mw.ts`, `rbac.mw.ts`, `rateLimit.mw.ts`, `idempotency.mw.ts`, `csrf.mw.ts`, `error.mw.ts`)
   - `domain/` (`errors/`, `state-machines/`, `types/`)
   - `repositories/`
   - `services/`
   - `infrastructure/` (`kyc/`, `sms/`, `storage/`, `media/`, `kms/`, `push/`, `payment/`, `queue/`)
   - `presentation/` (`routes/`, `controllers/`, `validators/`, `sockets/`)
   - `workers/` (BullMQ worker entrypoints & cron schedulers)
   - `scripts/` (DB index sync, `app_config` & `locations` seeders)
   - `app.ts` and `server.ts`
3. Implement `src/config/env.ts` with Zod validation for all required environment variables (MongoDB URI, Redis URL, JWT/Session secrets, R2 credentials, GCS KYC bucket & Cloud KMS key resource path, SMS Primary/Fallback keys, FCM credentials, SSLCommerz/bKash secrets, `ADMIN_ORIGIN`, `WEB_ORIGIN`, `INTERNAL_API_SECRET`). Fail fast on boot if any required var is missing in production.
4. Implement `GET /health` (liveness) and `GET /ready` (checks MongoDB `ping` and Redis `PING`, returning `200` or `503`).

Acceptance Criteria:
- `npm run build` (`tsc --noEmit`) passes with zero errors.
- `GET /health` and `GET /ready` respond cleanly in local dev.
```

#### Prompt 1.2 — Global Error Envelope, Versioning Middleware & Request Context
```text
Implement API Versioning, Request Tracing, and Error Handling in `backend/src/` strictly matching `api-spec.md` Sections 0, 11, and 12.

Requirements:
1. `src/domain/errors/AppError.ts`: Base error class and typed subclasses mapping 1:1 to every error code in `api-spec.md` Section 12.2 (`VALIDATION_ERROR`, `UNSUPPORTED_MEDIA_TYPE`, `PAYLOAD_TOO_LARGE`, `INVALID_OTP`, `OTP_EXPIRED`, `UNAUTHORIZED`, `SESSION_REVOKED`, `STEP_UP_REQUIRED`, `FORBIDDEN`, `KYC_REQUIRED`, `USER_SUSPENDED`, `USER_BANNED`, `NOT_FOUND`, `CONFLICT`, `IDEMPOTENCY_CONFLICT`, `LISTING_LIMIT_REACHED`, `IMEI_BLOCKED_STOLEN`, `NID_BANNED`, `NID_ALREADY_REGISTERED`, `DUPLICATE_ACTIVE_DISPUTE`, `FOUR_EYES_VIOLATION`, `SEGREGATION_VIOLATION`, `INVALID_STATE_TRANSITION`, `UNSUPPORTED_APP_VERSION`, `RATE_LIMIT_EXCEEDED`, `GATEWAY_UNAVAILABLE`, `INTERNAL_ERROR`, `SERVICE_UNAVAILABLE`).
2. `src/middlewares/requestId.mw.ts`: Reads or generates `X-Request-Id` (UUIDv4), attaches to `req.requestId`, sets `X-Request-Id` response header, and binds it to the Pino child logger.
3. `src/middlewares/version.mw.ts`:
   - Reads `X-App-Version` header; checks against cached `app_config` (`min_supported_app_version`, `deprecated_versions`, `sunset_date`).
   - Returns `426 Upgrade Required` (`UNSUPPORTED_APP_VERSION`) if below minimum.
   - Adds `Deprecation: true`, `Sunset`, and `Link: <...>; rel="deprecation"` headers for deprecated clients.
   - Adds `X-API-Version: 1` on all `/api/v1` responses.
4. `src/middlewares/error.mw.ts`:
   - Catches Zod errors → `400 VALIDATION_ERROR` with field-level `details`.
   - Catches MongoDB `11000` duplicate key errors → maps index name (`phone_hmac_active_uidx`, `nid_hmac_active_uidx`, `idempotency`, etc.) to `409` with exact domain error code.
   - Catches `AppError` → returns `{ error: { code, message, details, requestId, retryable } }`.
   - Catches unknown errors → logs full stack with `requestId`, returns sanitized `500 INTERNAL_ERROR` (never leaking stack traces or DB internals).

Acceptance Criteria:
- Unit tests verify Zod validation formatting, `11000` index-to-error mapping, `426` version blocking, and `500` sanitization.
```

#### Prompt 1.3 — Auth, RBAC, Rate-Limiting, Idempotency & CSRF Middlewares
```text
Implement the core security middlewares in `backend/src/middlewares/` matching `api-spec.md` Sections 0, 1, 2, 12.4 and `Architecture.md` Section 5.

Requirements:
1. `src/middlewares/auth.mw.ts`:
   - Supports Bearer JWT (`Authorization: Bearer <token>`) and HttpOnly cookie (`bk_session` for web / `bk_admin_session` for admin).
   - Validates `session_id` against Redis hot cache (fallback to `sessions` MongoDB collection on miss) to verify `revoked_at === null` and `expires_at > now`.
   - Verifies `X-Device-Fingerprint` binding against the session's `device_id`.
   - Attaches `req.auth = { userId, adminId, sessionId, role, scope, kycStatus, status, deviceId }` and enforces scope guards (`requireScope('user' | 'kyc_verified' | 'step_up' | 'admin')`).
   - Rejects suspended/banned users with `403 USER_SUSPENDED` / `USER_BANNED` (while still allowing `/api/v1/appeals`, `/api/v1/auth/logout`, `/api/v1/account/me`).
2. `src/middlewares/rbac.mw.ts`:
   - `requireAdminRole(...roles)` checking `ADMIN_SUPPORT`, `ADMIN_KYC_REVIEWER`, `ADMIN_MODERATOR`, `ADMIN_SUPER`.
   - Helper guards for Four-Eyes (`proposer_id !== approver_id` → `409 FOUR_EYES_VIOLATION`) and Segregation of Duties (`reviewer_admin_id !== issued_by_admin_id` → `409 SEGREGATION_VIOLATION`).
3. `src/middlewares/rateLimit.mw.ts`:
   - Redis sliding-window / token-bucket limiter returning `429 RATE_LIMIT_EXCEEDED` with `Retry-After` and `X-RateLimit-*` headers.
   - Presets matching `api-spec.md`: OTP (3/phone/15m, 10/IP/hr), Chat messages (30/min), Listing create (5/day), Search (60/min), Admin login (5/15m).
4. `src/middlewares/idempotency.mw.ts`:
   - Required on all mutating `POST`/`PATCH`/`DELETE` routes (except `/auth/otp/request`, `/auth/logout`, `/webhooks/*`).
   - Keys by `(route, actorId, Idempotency-Key)` in Redis (`24h` TTL).
   - Computes SHA-256 of canonical request body: same key + same body → replays cached status & JSON; same key + different body → `409 IDEMPOTENCY_CONFLICT`; concurrent in-flight → `409` or short lock wait.
5. `src/middlewares/csrf.mw.ts`:
   - Double-submit / header-verified CSRF protection (`X-CSRF-Token`) for all cookie-authenticated mutating web & admin routes.

Acceptance Criteria:
- Integration tests with Supertest verify revoked session rejection (`401 SESSION_REVOKED`), `Idempotency-Key` replay vs conflict (`409`), rate limit `429` headers, and RBAC `403`.
```

---

### Phase 2: Database Layer (32 Collections, Indexes, Seeders & ACID Transaction Helper)

#### Prompt 2.1 — Mongoose Models & `$jsonSchema` Validators (Groups 1–3: Identity, KYC, Listings & Geo)
```text
Create the Mongoose schemas and models in `backend/src/repositories/models/` strictly matching `Database-Schema.md` Sections 2.1, 2.2, and 2.3 (exact collection names, field names, types, enums, and `$jsonSchema` rules).

Collections to implement in this step:
- **Group 1 (Identity, Sessions & Config):** `users`, `admin_users`, `devices`, `consents`, `sessions`, `app_config`
- **Group 2 (Manual KYC & NID Integrity):** `kyc_submissions`, `kyc_attempts`, `banned_nid_hashes`, `nid_disputes`
- **Group 3 (Listings, Media Integrity & Geo):** `listings`, `listing_revisions`, `listing_imei`, `stolen_imei_reports`, `photo_hashes`, `locations`

Critical Schema Rules to Enforce:
- `users`: include `phone_active: Boolean` (true when active, omitted/null on deleted), `nid_active: Boolean` (true when linked, omitted/null on unlinked/deleted), `active_listing_count: Number` (default 0, min 0, max 5), `strikes_active`, `suspended_until`.
- `listing_imei`: include `is_live: Boolean` (true only for `PENDING_CHECK`/`ACTIVE`/`SOLD_PENDING_FEE`).
- `nid_disputes`: include `is_open: Boolean` (true when `OPEN`/`UNDER_REVIEW`).
- `kyc_submissions`: NEVER store raw NID numbers; store `nid_hmac`, `nid_last4`, `key_version`, `front_gcs_key`, `back_gcs_key`, `selfie_gcs_key`, `reviewer_admin_id`, `rejection_reason_code`.
- `listings`: store `category` (`SMARTPHONE` | `LAPTOP` | `ELECTRONICS`), `condition`, `price_bdt`, `location_id`, `area_snapshot`, `photos[]` (`r2_key`, `phash`, `width`, `height`), `imei_hash`, `status`, `active_expires_at`, `sold_at`, `sold_undo_expires_at`, `buyer_confirmed_sale`.
- Include `$jsonSchema` validation definitions in a shared `schemaValidators.ts` helper so they can be applied via `collMod` during index/schema migration.

Acceptance Criteria:
- All 16 models compile cleanly with TypeScript interfaces exported for service/repository layers.
```

#### Prompt 2.2 — Mongoose Models & `$jsonSchema` Validators (Groups 4–7: Chat, Moderation, Billing, Audit & Outbox)
```text
Create the remaining 16 Mongoose schemas and models in `backend/src/repositories/models/` strictly matching `Database-Schema.md` Sections 2.4–2.7.

Collections to implement in this step:
- **Group 4 (Chat & Safety):** `chat_threads`, `messages`, `blocks`
- **Group 5 (Moderation, Strikes, Appeals & Legal):** `moderation_cases`, `reports`, `strikes`, `enforcement_proposals`, `appeals`, `fraud_signals`, `legal_requests`
- **Group 6 (Seller Flat-Fee Billing & Credits):** `seller_fee_invoices`, `seller_fee_credits`, `sale_confirmations`
- **Group 7 (Audit, Notifications & Outbox):** `audit_logs`, `notifications`, `outbox_events`

Critical Schema Rules to Enforce:
- `chat_threads`: store `lock_flags: [String]` (enum: `MODERATION`, `BLOCKED`, `LISTING_CLOSED`), `last_message_at`, `last_message_seq`, `buyer_unread_count`, `seller_unread_count`.
- `messages`: store `seq` (unique per `thread_id`), `sender_id`, `client_msg_id`, `body`, `moderation_hold` (boolean), `deleted_for_everyone`.
- `seller_fee_invoices`: `gateway_tx_id` nullable string; `amount_bdt`, `vat_bdt`, `total_bdt`, `status` (`DUE`, `PAID`, `WAIVED`, `VOID`, `OVERDUE`, `DISPUTED`), `due_at`.
- `audit_logs`: append-only design (disable `updateOne`/`deleteOne` at repository level), includes `actor_type`, `actor_id`, `action`, `target_type`, `target_id`, `payload_hash`, `prev_hash` (or tamper-evident metadata), `created_at`.
- `outbox_events`: `event_type`, `aggregate_type`, `aggregate_id`, `payload`, `status` (`PENDING`, `PROCESSING`, `SENT`, `DEAD_LETTER`), `attempts`, `next_retry_at`, `idempotency_key`.

Acceptance Criteria:
- All 32 models exist, match `Database-Schema.md` field-for-field, and pass `tsc --noEmit`.
```

#### Prompt 2.3 — Index Synchronization Script, Atlas Search Definition & Seed Scripts
```text
Implement `backend/src/scripts/syncIndexes.ts`, `backend/src/scripts/seedConfig.ts`, and `backend/src/scripts/seedLocations.ts` matching `database.md` Sections 3–5 and `Database-Schema.md` Section 3.

Requirements:
1. **Partial & TTL Indexes (`syncIndexes.ts`):**
   - `users`: `{ phone_hmac: 1 }` unique with `partialFilterExpression: { phone_active: true }`; `{ nid_hmac: 1 }` unique with `partialFilterExpression: { nid_active: true }`.
   - `listing_imei`: `{ imei_hash: 1 }` unique with `partialFilterExpression: { is_live: true }`.
   - `nid_disputes`: `{ nid_hmac: 1 }` unique with `partialFilterExpression: { is_open: true }`.
   - `seller_fee_invoices`: `{ gateway_tx_id: 1 }` unique with `partialFilterExpression: { gateway_tx_id: { $type: "string" } }` (NO `sparse: true`).
   - `kyc_submissions`: `{ user_id: 1, status: 1 }` unique where `status: "PENDING"` (or enforce single pending submission).
   - All TTL indexes (`sessions.expires_at`, `outbox_events.expires_at`, `kyc_attempts.expires_at`, etc.) and compound query/queue indexes (`moderation_cases`, `listings`, `messages`, `notifications`).
   - Verify NO index uses `$ne` anywhere in `partialFilterExpression`.
2. **Atlas Search Index (`atlas-search-index.json`):**
   - Export the exact JSON definition for `listings_search_idx` (`title`, `brand`, `model`, `description`, facets on `category`, `condition`, `location_id`, `price_bdt`, `status: "ACTIVE"`).
3. **Seeders:**
   - `seedConfig.ts`: Seeds singleton `app_config` (`flat_fee_bdt`, `vat_percent`, `listing_ttl_days: 30`, `max_active_listings: 5`, `sold_undo_hours: 24`, `kyc_retention_days_approved`, `kyc_retention_days_rejected`, `min_supported_app_version`, `fee_grace_days`).
   - `seedLocations.ts`: Seeds Bangladesh divisions, districts, and Dhaka/major-city areas into `locations` (`division`, `district`, `area`, `slug`, `is_active`).
   - `seedAdmin.ts` (dev/bootstrap only): Seeds an initial `ADMIN_SUPER` user with Argon2id password hash and TOTP secret placeholder.
4. **ACID Transaction Helper (`src/repositories/transaction.ts`):**
   - `withTransaction(fn)` wrapping `mongoose.startSession()` + `session.withTransaction(...)` with automatic transient-error retry (`TransientTransactionError`, `UnknownTransactionCommitResult`) and `readConcern: 'snapshot'`, `writeConcern: { w: 'majority' }`.

Acceptance Criteria:
- Running `npx tsx src/scripts/syncIndexes.ts` against local/Atlas MongoDB replica set succeeds with zero index errors.
- `seedConfig.ts` and `seedLocations.ts` are idempotent (`upsert`).
```

---

### Phase 3: Infrastructure Adapters & External Integrations

#### Prompt 3.1 — Redis, BullMQ Queues, Cloud KMS (`MacSign`) & Storage Adapters (R2 + GCS CMEK)
```text
Implement the infrastructure adapters in `backend/src/infrastructure/` matching `Architecture.md` Sections 4, 5, and 6.

Requirements:
1. `src/config/redis.ts`: Shared `ioredis` connection pool + dedicated BullMQ connection config.
2. `src/infrastructure/queue/queues.ts`: Define typed BullMQ queues (`outbox-dispatcher`, `listing-auto-check`, `listing-expiry`, `suspension-expiry`, `sla-watchdog`, `kyc-retention-purge`, `chat-keyword-scan`, `phash-ioc-check`, `fee-lifecycle`, `reconciliation`, `buyer-sale-prompt`).
3. `src/infrastructure/kms/KmsHmacService.ts`:
   - Uses GCP Cloud KMS `MacSign` (`HMAC_SHA256`) to compute deterministic HMACs (`hashNid(nid)`, `hashPhone(phone)`, `hashImei(imei)`) tagged with `key_version`.
   - Includes a `LocalDevKmsHmacService` fallback (active ONLY when `NODE_ENV !== 'production'` and `KMS_MOCK=true`) for local testing.
4. `src/infrastructure/storage/R2StorageAdapter.ts`:
   - Uploads processed public listing photos to Cloudflare R2 (`listings/{listingId}/{photoId}.webp`), deletes objects on listing removal/purge, and generates public CDN URLs.
5. `src/infrastructure/storage/KycGcsStorageAdapter.ts`:
   - Uploads private KYC documents (`front`, `back`, `selfie`) to the dedicated GCS CMEK bucket (`becha-kyc` project) with `kmsKeyName` enforcement.
   - Generates short-lived (60s) signed URLs or streams decrypted bytes for watermarked admin viewing.
   - Implements `deleteKycObjects(keys[])` for retention purge.
6. `src/infrastructure/media/ImageSanitizer.ts`:
   - Validates magic bytes via `file-type` (allow only JPEG, PNG, WebP; reject SVG/HTML/PDF/executables).
   - Enforces max file size (5 MB listing photo, 8 MB KYC doc).
   - Uses `sharp` to strip ALL EXIF/GPS metadata, auto-orient, resize within bounds, re-encode to WebP (listings) or JPEG/WebP (KYC), and compute 64-bit dHash/pHash for `photo_hashes`.

Acceptance Criteria:
- Unit tests verify `ImageSanitizer` strips EXIF GPS tags, rejects spoofed `.jpg` magic bytes (e.g., SVG/PNG renamed to `.jpg`), and outputs consistent dHash/pHash values.
```

#### Prompt 3.2 — SMS, FCM Push, Payment Gateways (SSLCommerz / bKash) & Manual KYC Provider
```text
Implement the remaining infrastructure adapters in `backend/src/infrastructure/` matching `Architecture.md` Sections 4 & 5 and `PRD.md`.

Requirements:
1. `src/infrastructure/sms/SmsService.ts`:
   - `ISmsProvider` with Primary BD SMS gateway adapter + Fallback BD SMS gateway adapter.
   - `sendOtpSync(phone, otpCode, purpose)`: Synchronous call with 4s timeout per provider and automatic failover to Fallback if Primary fails/times out. Never logs raw OTP or raw phone in production logs.
   - `sendTransactionalSms(phone, message)`: Used by outbox worker for non-OTP alerts.
2. `src/infrastructure/push/FcmService.ts`:
   - Uses `firebase-admin` to send push notifications to active `devices.fcm_token` entries and automatically marks invalid/unregistered tokens (`messaging/registration-token-not-registered`) inactive.
3. `src/infrastructure/payment/PaymentGatewayAdapter.ts`:
   - Unified interface for **SSLCommerz** and **bKash Merchant** (seller flat-fee invoice payments ONLY — never buyer-seller item payments).
   - `createCheckoutSession(invoice)` → returns `{ gatewayUrl, sessionRef }`.
   - `verifyWebhookSignature(headers, rawBody)` → strict HMAC/signature verification + IP/merchant validation.
   - `queryTransactionStatus(gatewayTxId)` → used by `gateway-reconcile-cron` to confirm pending invoices.
4. `src/infrastructure/kyc/ManualReviewProvider.ts`:
   - Implements `IKycProvider` (`submitForReview`, `getReviewStatus`) strictly as a manual-review queue adapter (creates `kyc_submissions` + `moderation_cases` / KYC queue item; ZERO external e-KYC/Porichoy calls).

Acceptance Criteria:
- Unit tests verify SMS primary-to-fallback failover on timeout/5xx and SSLCommerz/bKash webhook signature verification.
```

---

### Phase 4: Feature — Auth, OTP (Sync), Durable Sessions, Consents & Account Settings (`Flows A.1, A.5, A.6, A.7`)

#### Prompt 4.1 — Auth Endpoints, Sync OTP, Session Management & Device Step-Up
```text
Implement the Auth & Session feature across `repositories/`, `services/auth/`, `presentation/controllers/auth.controller.ts`, `presentation/validators/auth.validator.ts`, and `presentation/routes/auth.routes.ts` matching `api-spec.md` Section 1, `PRD.md` Flows A.1 & A.5, and `database.md`.

Endpoints to Implement:
1. `POST /api/v1/auth/otp/request`:
   - Validates BD phone (`+8801[3-9]\d{8}`), `purpose` (`LOGIN` | `STEP_UP` | `PHONE_CHANGE`), and `X-Device-Fingerprint`.
   - Checks `users` via `phone_hmac` (`phone_active: true`); rejects `USER_BANNED` early if applicable.
   - Generates 6-digit CSPRNG OTP, hashes with Argon2id/SHA-256+salt in Redis (`ttl: 300s`, `maxAttempts: 5`), and calls `smsService.sendOtpSync()` synchronously (Notification `N-01`).
2. `POST /api/v1/auth/otp/verify`:
   - Verifies OTP (constant-time / Argon2 verify), increments attempt counter on failure (`INVALID_OTP` / `OTP_EXPIRED`).
   - Upserts `users` (on `LOGIN` for new user, requires `consents` payload or returns `needs_consent: true`), upserts `devices`, records `consents` (`TOS`, `PRIVACY`, `KYC_CONSENT`) if provided, creates durable `sessions` document + Redis session cache, and returns `{ accessToken, refreshToken, sessionId, user }` (plus HttpOnly cookies for web clients).
3. `POST /api/v1/auth/token/refresh`: Rotates refresh token safely (detects reuse → revokes entire session family).
4. `POST /api/v1/auth/logout` & `POST /api/v1/auth/logout-all`: Revokes current or all user sessions in MongoDB + Redis.
5. `GET /api/v1/auth/sessions` & `DELETE /api/v1/auth/sessions/:sessionId`: List and revoke active sessions.
6. `POST /api/v1/auth/step-up/verify`: Upgrades session `scope` to `step_up` (15m TTL) for sensitive actions (phone change, account deletion).

Acceptance Criteria:
- Supertest suite covers new user signup + consent recording, wrong OTP lockout after 5 attempts, refresh token rotation & reuse detection, and `logout-all`.
```

#### Prompt 4.2 — Account Profile, Device FCM Registration, Blocks & Account Deletion (`T13`)
```text
Implement User Account & Privacy endpoints matching `api-spec.md` Section 2, `PRD.md` Flows A.6 & A.7, and Transaction `T13`.

Endpoints to Implement:
1. `GET /api/v1/account/me` & `PATCH /api/v1/account/me`: View profile, KYC status, active listing quota (`active_listing_count` / 5), strike summary, and update display name / preferred area (`location_id`).
2. `POST /api/v1/account/devices` & `DELETE /api/v1/account/devices/:deviceId`: Register/update FCM push token and device metadata.
3. `GET /api/v1/account/consents`: View consent history.
4. `GET /api/v1/account/blocks`, `POST /api/v1/account/blocks`, `DELETE /api/v1/account/blocks/:blockedUserId`:
   - Blocking a user creates a `blocks` record and updates any shared `chat_threads` to add `BLOCKED` to `lock_flags[]` (unblocking removes `BLOCKED` if no reverse block exists).
5. `DELETE /api/v1/account/me` (Requires `step_up` scope, **Transaction `T13`**):
   - Blocks deletion if user has `DUE` or `OVERDUE` `seller_fee_invoices` (`409` with unpaid invoice details).
   - Inside ACID transaction `T13`: anonymizes `users` (`phone_active` unset, `nid_active` unset, `status: 'DELETED'`, `deleted_at`), closes all `ACTIVE`/`PENDING_CHECK` listings (`DELETED`), decrements `active_listing_count` to 0, releases `listing_imei.is_live`, revokes all `sessions`, deactivates `devices`, and writes `audit_logs` + `outbox_events` (`N-24`).

Acceptance Criteria:
- Integration test verifies `T13` blocks deletion when an unpaid invoice exists, and cleanly anonymizes PII + frees `phone_active`/`nid_active` + closes listings when clear.
```

---

### Phase 5: Feature — Manual KYC, Step-Up Verification & NID Disputes (`Flows A.3, A.4, A.8`)

#### Prompt 5.1 — KYC Submission (Direct Upload), Status & NID Dispute Flow (`T4`–`T6` Prep)
```text
Implement Manual KYC & NID Dispute endpoints matching `api-spec.md` Section 3, `PRD.md` Flows A.3, A.4, A.8, and `database.md`.

Endpoints to Implement:
1. `POST /api/v1/kyc/submissions` (Multipart form-data direct to Express, max 8MB/file):
   - Requires `user` auth; rejects if user already has `kyc_status === 'VERIFIED'` (unless `submission_type` is `STEP_UP` or `MIGRATION`) or already has a `PENDING` submission (`409`).
   - Validates `nid_number` format (10, 13, or 17 digits), computes `nid_hmac` via `KmsHmacService` (`key_version`), stores only `nid_hmac` + `nid_last4`.
   - Checks `banned_nid_hashes` (`403 NID_BANNED` + logs `fraud_signals`).
   - Checks `users` where `nid_hmac` & `nid_active: true` (`409 NID_ALREADY_REGISTERED` with hint to open an NID Dispute).
   - Sanitizes `front`, `back`, `selfie` images via `ImageSanitizer` (EXIF stripped) and uploads to GCS CMEK bucket (`KycGcsStorageAdapter`).
   - Records `kyc_attempts`, creates `kyc_submissions` (`status: 'PENDING'`), emits `outbox_events` (`N-02` KYC Submitted).
2. `GET /api/v1/kyc/submissions/latest`: Returns current status, `submission_type`, `rejection_reason_code` (never raw NID or GCS keys).
3. `POST /api/v1/kyc/disputes` & `GET /api/v1/kyc/disputes/latest`:
   - Allows a user encountering `NID_ALREADY_REGISTERED` to submit an NID ownership dispute (`nid_disputes` with `is_open: true`).
   - Enforces partial unique index `{ nid_hmac: 1 }` where `is_open: true` → `409 DUPLICATE_ACTIVE_DISPUTE`.

Acceptance Criteria:
- Integration tests verify EXIF stripping, GCS upload mock, `NID_BANNED` rejection, `NID_ALREADY_REGISTERED` rejection, and `DUPLICATE_ACTIVE_DISPUTE` enforcement.
```

---

### Phase 6: Feature — Discovery, Listings, Integrity Checks, 5-Slot Cap & Flat-Fee Billing (`Flows B.1–B.2, C.1–C.2, T1–T3, T10–T12, T15`)

#### Prompt 6.1 — Public Discovery, Search & Geo Endpoints
```text
Implement public read endpoints matching `api-spec.md` Section 4 and `database.md` Section 4 (Aggregations).

Endpoints to Implement:
1. `GET /api/v1/locations`: Cached list of active Bangladesh divisions, districts, and areas (`locations` collection, Redis 1h cache).
2. `GET /api/v1/listings` (Public Discovery & Search):
   - Supports `q` (Atlas Search `listings_search_idx` with fallback regex/text search in local dev), `category` (`SMARTPHONE` | `LAPTOP` | `ELECTRONICS`), `condition`, `locationId`, `minPrice`, `maxPrice`, `sort` (`newest` | `price_asc` | `price_desc`), and cursor/page pagination.
   - Filters strictly to `status: 'ACTIVE'`, `active_expires_at > now`, and returns public seller summary (`display_name`, `kyc_verified: true`, `member_since`, never phone/NID).
3. `GET /api/v1/listings/:listingId`:
   - Returns full listing detail, sanitized `photos[]` R2 URLs, `area_snapshot`, and seller summary.
   - Increments `view_count` asynchronously via Redis HyperLogLog/counter batching (do not write-lock MongoDB on every GET).

Acceptance Criteria:
- Search filters, price range validation, and cursor pagination pass integration tests; `PENDING_CHECK`, `SOLD`, `REMOVED_ADMIN`, and `EXPIRED` listings are never leaked in public search.
```

#### Prompt 6.2 — Listing State Machine, Direct Photo Upload, 5-Slot Cap & Integrity (`T1`, `T10`, `T11`)
```text
Implement Seller Listing Lifecycle endpoints and domain state machine matching `api-spec.md` Section 5, `PRD.md` Flow C.1, `database.md` (`T1`, `T10`, `T11`), and `Database-Schema.md`.

Requirements:
1. `src/domain/state-machines/listingStateMachine.ts`: Pure state transition table (`DRAFT` / `PENDING_CHECK` → `ACTIVE` | `REJECTED_AUTO` | `PENDING_REVIEW`; `ACTIVE` → `SOLD_PENDING_FEE` | `EXPIRED` | `DELETED` | `REMOVED_ADMIN`; `EXPIRED` → `ACTIVE` via renew; `SOLD_PENDING_FEE` → `ACTIVE` via 24h undo; etc.). Reject invalid transitions with `409 INVALID_STATE_TRANSITION`.
2. `POST /api/v1/listings` (Requires `kyc_verified` scope + `Idempotency-Key`, Multipart direct upload up to 8 photos, **Transaction `T1`**):
   - Rejects if user has `OVERDUE` `seller_fee_invoices` (`403`).
   - Checks `stolen_imei_reports` if IMEI provided (`409 IMEI_BLOCKED_STOLEN` + logs `fraud_signals`).
   - Sanitizes all photos via `ImageSanitizer` (magic bytes, EXIF strip, WebP, pHash) and uploads to Cloudflare R2 (`R2StorageAdapter`).
   - Inside ACID transaction `T1`:
     - Atomically increments `users.active_listing_count` with precondition `active_listing_count < 5` (else `409 LISTING_LIMIT_REACHED`).
     - Inserts `listings` (`status: 'PENDING_CHECK'`), `listing_revisions` (rev 1), `listing_imei` (`is_live: true`, catches `11000` → `409` duplicate live IMEI), `photo_hashes`, and `outbox_events` (`LISTING_AUTO_CHECK_REQUESTED`).
3. `GET /api/v1/seller/listings` & `PATCH /api/v1/listings/:listingId`:
   - Edit title/description/price/photos (`listing_revisions` snapshot); major edits re-trigger `PENDING_CHECK`.
4. `DELETE /api/v1/listings/:listingId` (**Transaction `T10`**):
   - Marks `DELETED`, decrements `active_listing_count`, sets `listing_imei.is_live = false`, adds `LISTING_CLOSED` to all `chat_threads.lock_flags[]`, and schedules R2 photo cleanup.
5. `POST /api/v1/listings/:listingId/renew` (**Transaction `T11`**):
   - Renews `EXPIRED` listing back to `ACTIVE` (`active_expires_at = now + 30d`), enforcing the 5-slot cap atomically.

Acceptance Criteria:
- Concurrency test: 2 simultaneous `POST /api/v1/listings` requests when user has 4 active listings → exactly 1 succeeds, 1 returns `409 LISTING_LIMIT_REACHED`, and `active_listing_count === 5`.
- Duplicate live IMEI returns `409`.
```

#### Prompt 6.3 — Mark Sold, 24h Undo Sold, Buyer Sale Confirmation & Flat-Fee Billing (`T2`, `T3`, `T12`, `T15`)
```text
Implement Sale Lifecycle & Seller Flat-Fee Billing matching `api-spec.md` Sections 5 & 8, `PRD.md` Flow C.2, and Transactions `T2`, `T3`, `T12`, `T15`.

Endpoints to Implement:
1. `POST /api/v1/listings/:listingId/mark-sold` (**Transaction `T2`**):
   - Transitions `ACTIVE` → `SOLD_PENDING_FEE`, sets `sold_at` and `sold_undo_expires_at = now + 24h`.
   - Decrements `users.active_listing_count`, sets `listing_imei.is_live = false`, adds `LISTING_CLOSED` to `chat_threads.lock_flags[]`.
   - Checks `seller_fee_credits` (FIFO available credit): if credit exists, consumes credit and marks invoice `WAIVED` (or zero-due); otherwise creates `seller_fee_invoices` (`amount_bdt`, `vat_bdt`, `total_bdt`, `status: 'DUE'`, `due_at`) and emits `outbox_events` (`N-14` Fee Invoice Issued, plus `BUYER_SALE_PROMPT` if a `buyer_id` was selected).
2. `POST /api/v1/listings/:listingId/undo-sold` (**Transaction `T3`**):
   - Allowed only within 24h (`now < sold_undo_expires_at`) and only if invoice is not `PAID`.
   - Atomically checks `active_listing_count < 5`, increments `active_listing_count`, restores `ACTIVE`, restores `listing_imei.is_live = true` (if not claimed by another listing), voids `DUE` invoice (`VOID`) or restores consumed `seller_fee_credits`, and removes `LISTING_CLOSED` from `chat_threads.lock_flags[]`.
3. `POST /api/v1/sale-confirmations/:confirmationId/respond` (**Transaction `T15`**):
   - Buyer confirms (`CONFIRMED`) or denies (`DENIED`) the sale; updates `sale_confirmations` and `listings.buyer_confirmed_sale`.
4. `GET /api/v1/seller/invoices`, `POST /api/v1/seller/invoices/:invoiceId/checkout`, `POST /api/v1/seller/invoices/:invoiceId/dispute`:
   - `checkout` calls `PaymentGatewayAdapter.createCheckoutSession()` (SSLCommerz/bKash) and returns `{ checkoutUrl }`.
5. `POST /api/v1/webhooks/payments/:provider` (`sslcommerz` | `bkash`, **Transaction `T12`**):
   - Verifies webhook signature (`401`/`400` on invalid).
   - Idempotently updates `seller_fee_invoices` (`status: 'PAID'`, `gateway_tx_id`, `paid_at`) using `gateway_tx_id` unique partial index (`$type: "string"`), writes `audit_logs`, and emits `outbox_events` (`N-15` Payment Receipt).

Acceptance Criteria:
- Integration tests verify `T2` credit consumption vs `DUE` invoice creation, `T3` 24h undo window & 5-slot check, and `T12` idempotent webhook replay.
```

---

### Phase 7: Feature — Real-Time Chat (Socket.IO `/v1`), Reports & Appeals (`Flows B.3–B.4, C.3, T14`)

#### Prompt 7.1 — Chat REST Endpoints, Socket.IO `/v1` Gateway & Derived `lock_flags[]` (`T14`)
```text
Implement Real-Time Chat matching `api-spec.md` Section 6, `Architecture.md` Section 4 & 5, `PRD.md` Flow B.3, and Transaction `T14`.

Requirements:
1. `src/domain/chat/deriveChatStatus.ts`:
   - Pure helper computing effective thread status from `lock_flags[]` in strict precedence:
     `MODERATION` → `LOCKED_MODERATION` > `BLOCKED` → `BLOCKED` > `LISTING_CLOSED` → `READ_ONLY_LISTING_CLOSED` > `ACTIVE`.
2. **REST Endpoints:**
   - `POST /api/v1/listings/:listingId/threads` (**Transaction `T14`**): Requires `kyc_verified`; rejects self-chat (`buyer_id === seller_id`) and blocked users (`blocks`); atomically upserts `chat_threads` (`{ listing_id, buyer_id }` unique index) and emits `outbox_events` if newly created.
   - `GET /api/v1/chats`: Paginated thread list with derived status, unread count, and listing snapshot.
   - `GET /api/v1/chats/:threadId/messages`: Supports `afterSeq` (reconnect catch-up) and `beforeSeq` (scrollback); filters out `moderation_hold: true` for non-sender recipients.
   - `POST /api/v1/chats/:threadId/messages`: Validates derived status === `ACTIVE` (`403`/`409` if locked/blocked/closed), enforces `client_msg_id` idempotency, atomically increments `last_message_seq`, inserts `messages`, updates unread count, emits Socket.IO `message:new` + `outbox_events` (`CHAT_KEYWORD_SCAN`, `N-12` Push if recipient offline).
   - `POST /api/v1/chats/:threadId/read`: Marks messages read up to `seq` and emits `thread:read`.
3. **Socket.IO `/v1` Namespace (`src/presentation/sockets/chat.socket.ts`):**
   - Uses `@socket.io/redis-adapter`.
   - Authenticates handshake via JWT/session cookie + `X-Device-Fingerprint`; verifies session in Redis.
   - Joins `user:{userId}` and authorized `thread:{threadId}` rooms; handles `message:send`, `typing:start`, `typing:stop`, `thread:read`, and reconnect sync.

Acceptance Criteria:
- Integration tests verify `T14` idempotent thread creation, `lock_flags[]` precedence (`MODERATION` overrides `LISTING_CLOSED`), `afterSeq` reconnect catch-up, and `client_msg_id` deduplication.
```

#### Prompt 7.2 — User Reports & Appeals Endpoints (`Flows B.4, C.3`)
```text
Implement User Safety Reporting & Appeals matching `api-spec.md` Section 7 and `PRD.md` Flows B.4 & C.3.

Endpoints to Implement:
1. `POST /api/v1/reports`:
   - Allows `user` (or `kyc_verified`) to report a `LISTING`, `USER`, or `MESSAGE`.
   - Prevents duplicate open reports by the same reporter for the same target.
   - Creates `reports` document and atomically creates or attaches to an open `moderation_cases` item with SLA deadline (`sla_due_at`), recalculating priority if multiple distinct reporters flag the same target.
2. `GET /api/v1/appeals` & `POST /api/v1/appeals`:
   - Accessible even when `status === 'SUSPENDED'` or `'BANNED'` (for `BAN_APPEAL` / `STRIKE_APPEAL` / `LISTING_REMOVAL_APPEAL`).
   - Creates `appeals` record + `moderation_cases` entry (`case_type: 'APPEAL'`) and emits `outbox_events` (`N-18`).

Acceptance Criteria:
- Integration tests verify suspended/banned users can submit an appeal (`201`) while still blocked from creating listings or chats (`403`).
```

---

### Phase 8: Feature — Admin Portal Backend & BullMQ Background Workers (`Flows D.1–D.11, T4–T9, T16`)

#### Prompt 8.1 — Admin Auth (2FA), KYC Review Queue & NID Dispute Resolution (`Flows D.1–D.3, T4–T6`)
```text
Implement Admin Auth and KYC Review endpoints matching `api-spec.md` Sections 9.1–9.3, `PRD.md` Flows D.1–D.3, and Transactions `T4`, `T5`, `T6`.

Endpoints to Implement:
1. `POST /api/v1/admin/auth/login` & `POST /api/v1/admin/auth/logout`:
   - Verifies email + Argon2id password + TOTP 2FA code (`speakeasy`/`otplib`).
   - Enforces strict IP/rate-limit (`5/15m`), creates `bk_admin_session` cookie + `sessions` (`actor_type: 'ADMIN'`), logs `audit_logs`.
2. `GET /api/v1/admin/kyc/queue` & `POST /api/v1/admin/kyc/:submissionId/claim`:
   - Atomic `findOneAndUpdate` claim (`claimed_by_admin_id`, `claim_expires_at = now + 15m`) to prevent two reviewers working the same submission.
3. `GET /api/v1/admin/kyc/:submissionId/media/:side` (`front` | `back` | `selfie`):
   - Streams decrypted/signed GCS CMEK image with 60s expiry or dynamic watermark (`adminId + timestamp`), and writes `audit_logs` (`KYC_MEDIA_VIEWED`).
4. `POST /api/v1/admin/kyc/:submissionId/decision` (`APPROVE` | `REJECT` | `REQUEST_RECAPTURE` | `FLAG_FORGERY`):
   - **Transaction `T4` (`NEW`):** Sets `kyc_submissions.status = 'APPROVED'`, updates `users` (`kyc_status: 'VERIFIED'`, `nid_hmac`, `nid_active: true`, `kyc_verified_at`), sets retention purge timestamp, writes `audit_logs` & `outbox_events` (`N-03`).
   - **Transaction `T5` (`STEP_UP` / `MIGRATION`):** Verifies `nid_hmac` matches existing `users.nid_hmac` (else rejects with mismatch fraud signal), clears step-up hold.
   - **Transaction `T6` (`REJECT` / `RECAPTURE` / `FLAG_FORGERY`):** Updates `kyc_submissions`, logs `fraud_signals` if forgery, schedules `failed-kyc-purge` if rejected, emits `outbox_events` (`N-04` / `N-05`).
5. `GET /api/v1/admin/kyc/disputes` & `POST /api/v1/admin/kyc/disputes/:disputeId/resolve`:
   - Resolves `nid_disputes` (`is_open: false`), optionally transferring/unlinking NID or rejecting claim with `audit_logs`.

Acceptance Criteria:
- Integration tests verify TOTP 2FA login, atomic queue claim conflict (`409`), `T4` NID uniqueness enforcement, and `audit_logs` creation on every media view and decision.
```

#### Prompt 8.2 — Admin Moderation, Strike Ladder, Four-Eyes Bans, Appeals, Billing & Legal (`Flows D.4–D.11, T7–T9, T16`)
```text
Implement the remaining Admin Portal endpoints matching `api-spec.md` Sections 9.4–9.11, `PRD.md` Flows D.4–D.11, and Transactions `T7`, `T8`, `T9`, `T16`.

Endpoints to Implement:
1. **Listing & Case Moderation (`D.4`–`D.5`):**
   - `GET /api/v1/admin/moderation/cases`, `POST /api/v1/admin/moderation/cases/:caseId/claim`, `POST /api/v1/admin/moderation/cases/:caseId/decision` (approve/reject listing, remove listing + `T10` `LISTING_CLOSED`, add `MODERATION` lock to `chat_threads`, hide `moderation_hold` messages).
2. **Strikes & Auto-Suspension (`D.6`, Transaction `T9`):**
   - `POST /api/v1/admin/users/:userId/strikes`: Issues strike (`MINOR`/`MAJOR`/`CRITICAL`), recalculates active strike points, and inside `T9` auto-suspends user (`7d`/`30d` based on ladder) if threshold reached, closing/pausing active listings and revoking sessions.
3. **Four-Eyes Permanent NID Ban (`D.7`, Transaction `T7`):**
   - `POST /api/v1/admin/enforcement/ban-proposals`: `ADMIN_MODERATOR` proposes permanent ban (`enforcement_proposals`, 48h expiry).
   - `POST /api/v1/admin/enforcement/ban-proposals/:proposalId/decide`: Second distinct admin (`proposer_id !== approver_id`, enforced via `FOUR_EYES_VIOLATION`) approves → inside `T7`, inserts `banned_nid_hashes`, sets `users.status = 'BANNED'`, unsets `nid_active`/`phone_active` if policy requires or keeps banned lock, closes all listings, revokes all sessions, emits `N-21`.
4. **Appeals (`D.8`, Transaction `T8`):**
   - `GET /api/v1/admin/appeals` & `POST /api/v1/admin/appeals/:appealId/decide`: Enforces **Segregation of Duties** (`reviewer_admin_id !== issued_by_admin_id` → `SEGREGATION_VIOLATION`). Inside `T8`, upholding a ban/strike appeal removes `banned_nid_hashes` / voids `strikes` / restores `users.status = 'ACTIVE'`.
5. **Fee Invoice Disputes & Credits (`D.9`, Transaction `T16`):**
   - `POST /api/v1/admin/invoices/:invoiceId/dispute-decision`: `WAIVE` (voids fee or issues `seller_fee_credits`) or `UPHOLD` inside `T16`.
6. **Legal Disclosure, Audit Export & App Config (`D.10`–`D.11`):**
   - `POST /api/v1/admin/legal-requests` & `GET /api/v1/admin/legal-requests/:id/export` (`ADMIN_SUPER` only, strict `audit_logs`).
   - `GET /api/v1/admin/audit-logs` & `PATCH /api/v1/admin/config` (`ADMIN_SUPER` updates `app_config` & invalidates Redis cache).

Acceptance Criteria:
- Tests verify `FOUR_EYES_VIOLATION` when same admin proposes & approves a ban, `SEGREGATION_VIOLATION` when original moderator reviews their own appeal, and `T7`/`T8`/`T9`/`T16` atomicity.
```

#### Prompt 8.3 — BullMQ Outbox Dispatcher, Event Workers & Scheduled Crons
```text
Implement all BullMQ background workers and cron jobs in `backend/src/workers/` matching `Architecture.md` Sections 4 & 5, `database.md`, and `PRD.md` Notifications `N-02`–`N-26`.

Workers & Crons to Implement:
1. `outbox-dispatcher` (polls/triggers on `outbox_events` `status: 'PENDING'`, dispatches to FCM/SMS/email/queues with exponential backoff, moves to `DEAD_LETTER` after max retries).
2. `listing-auto-check` (runs on `T1` submit within 15s SLA: checks `photo_hashes` against banned/stolen IOCs, keyword rules, duplicate pHash across accounts → promotes `PENDING_CHECK` → `ACTIVE` + `N-08`, or routes to `PENDING_REVIEW` / `REJECTED_AUTO`).
3. `chat-keyword-scan` & `message-hold-sync` (scans new messages for prohibited keywords/off-platform scam links; sets `moderation_hold: true` + creates `moderation_cases` if flagged).
4. `phash-ioc-check` (background perceptual hash similarity check).
5. `buyer-sale-prompt` (schedules `N-16` sale confirmation prompt to buyer after `mark-sold`).
6. **Scheduled Crons (BullMQ Repeatables):**
   - `listing-expiry-cron` (every 15m): Expires `ACTIVE` listings past `active_expires_at`, decrements `active_listing_count`, sets `listing_imei.is_live = false`, adds `LISTING_CLOSED` to chats, notifies `N-11`.
   - `suspension-expiry-cron` (every 15m): Restores `SUSPENDED` users past `suspended_until` → `ACTIVE` + `N-22`.
   - `sla-watchdog-cron` (every 5m): Flags `moderation_cases` at 75% SLA (warning) and 100% SLA (breach alert) + releases expired `claim_expires_at` locks.
   - `kyc-retention-purge-cron`, `failed-kyc-purge`, `kyc-field-purge` (daily): Deletes expired GCS CMEK KYC objects and scrubs retained metadata per `app_config` retention windows.
   - `ban-proposal-expiry` (hourly): Expires unapproved `enforcement_proposals` after 48h.
   - `fee-overdue-cron` (hourly): Marks `DUE` invoices past `due_at` → `OVERDUE` (blocking new listings).
   - `gateway-reconcile-cron` (every 30m): Queries SSLCommerz/bKash for stuck/pending checkout sessions and runs `T12` if paid.
   - `slot-reconcile-cron` (daily): Audits `users.active_listing_count` against actual `ACTIVE`/`PENDING_CHECK` listing counts and heals any drift with `audit_logs`.

Acceptance Criteria:
- Worker unit/integration tests verify `outbox_events` retry & dead-lettering, `listing-auto-check` promotion to `ACTIVE`, `listing-expiry-cron` slot decrement, and `slot-reconcile-cron` drift healing.
```

---

### Phase 9: Backend Automated Testing, Security & Contract Verification

#### Prompt 9.1 — Comprehensive Backend Test Suite & OpenAPI/Contract Check
```text
Create a complete automated test suite in `backend/tests/` covering unit, concurrency, integration, and security tests before starting the frontend.

Requirements:
1. **Unit Tests:** All state machines (`listingStateMachine`, `deriveChatStatus`, strike ladder, fee/VAT calculation, `ImageSanitizer`, `KmsHmacService`).
2. **ACID & Concurrency Tests (`mongodb-memory-server` replica set or Docker Mongo RS):**
   - `T1` 5-slot cap race condition (parallel requests).
   - `T2` + `T3` Mark Sold / Undo Sold / Invoice & Credit lifecycle.
   - `T4` + `T7` + `T8` KYC Approve / Four-Eyes Ban / Appeal Overturn.
   - `T12` Duplicate payment webhook idempotency.
   - `T13` Account deletion blocked by overdue invoice vs clean anonymization.
   - `T14` Concurrent first-chat thread creation.
3. **Security & IDOR Tests:**
   - Seller A cannot edit/delete/mark-sold Seller B's listing (`403`).
   - User C cannot read User A–B's `chat_threads` or `messages` (`403`).
   - Regular user cannot access `/api/v1/admin/*` (`403`).
   - Same admin cannot approve own ban proposal (`409 FOUR_EYES_VIOLATION`) or review own appeal (`409 SEGREGATION_VIOLATION`).
   - Unverified user cannot post listing or start chat (`403 KYC_REQUIRED`).
4. **Contract Verification:** Ensure every endpoint in `api-spec.md` returns the exact JSON envelope, status codes, `X-API-Version: 1`, and `X-Request-Id`.

Acceptance Criteria:
- `npm test` runs cleanly with 100% pass rate and >80% service/domain coverage.
```

---

## PART II — FRONTEND (Next.js App Router: User App & Admin Portal)

> **Important Architecture Rule (`Architecture.md` Section 2 & 3):**
> - Do **NOT** proxy file uploads (KYC documents or listing photos) through Next.js API Route Handlers (Vercel/Next serverless ~4.5 MB limit). Browser uploads MUST go **directly** to `https://api.bechakena.com/api/v1/...` with `credentials: 'include'`, `X-CSRF-Token`, `X-Device-Fingerprint`, `X-App-Version`, and `Idempotency-Key`.
> - Admin Portal runs as a separate Next.js app (or isolated origin `admin.bechakena.com`) with strict CSP and no shared auth cookies with `bechakena.com`.

---

### Phase 10: Next.js User App (`web/`)

#### Prompt 10.1 — User Web App Bootstrap, API Client & Auth/OTP Flow
```text
Initialize the `web/` Next.js (App Router, TypeScript, Tailwind CSS) user application for `bechakena.com` matching `Architecture.md` and `api-spec.md`.

Requirements:
1. Shared API client (`src/lib/apiClient.ts`) targeting `NEXT_PUBLIC_API_BASE_URL` (`https://api.bechakena.com/api/v1`) with:
   - `credentials: 'include'` for HttpOnly session cookies.
   - Automatic `X-Request-Id`, `X-App-Version`, `X-Device-Fingerprint`, `X-CSRF-Token`, and `Idempotency-Key` (UUIDv4) generation on mutations.
   - Standardized error parser handling `VALIDATION_ERROR`, `SESSION_REVOKED` (redirect to login), `UNSUPPORTED_APP_VERSION` (`426` update banner), and `RATE_LIMIT_EXCEEDED` (`429` retry countdown).
2. **Auth & Onboarding Pages (`/login`, `/verify-otp`, `/consent`):**
   - BD phone input (`+8801...`), OTP countdown & resend, consent checkboxes (`TOS`, `PRIVACY`, `KYC_CONSENT`) for new users, and Step-Up OTP modal for sensitive account actions.

Acceptance Criteria:
- User can sign in via OTP, persist session across reloads, and log out cleanly.
```

#### Prompt 10.2 — Public Discovery (SSR), Listing Detail & Manual KYC Submission UI
```text
Implement Discovery, Listing Detail, and Manual KYC pages in `web/`.

Requirements:
1. **Home & Search (`/`, `/search`):** Server-rendered (SSR/RSC) initial feed fetching `GET /api/v1/listings` and `GET /api/v1/locations`; client-side filters for `category` (Smartphone, Laptop, Electronics), `condition`, `locationId`, price range, and sort; verified-seller badge on cards.
2. **Listing Detail (`/listings/[id]`):** Photo gallery, price in BDT, area snapshot, verified seller badge, "Chat with Seller" CTA (triggers KYC gate modal if unverified), and "Report Listing" modal (`POST /api/v1/reports`).
3. **Manual KYC Flow (`/kyc`):**
   - Status tracker (`UNVERIFIED`, `PENDING`, `RECAPTURE_REQUIRED`, `VERIFIED`, `REJECTED`).
   - Direct-upload form (`POST /api/v1/kyc/submissions`) to Express API with NID number input, front/back NID photo capture/upload, selfie capture/upload, and client-side size/type preview.
   - NID Dispute form (`/kyc/dispute`) when `NID_ALREADY_REGISTERED` (`409`) occurs.

Acceptance Criteria:
- Public pages render SSR without auth; KYC upload posts directly to `api.bechakena.com` and displays `PENDING` state.
```

#### Prompt 10.3 — Seller Dashboard, Post Ad, Mark Sold / 24h Undo, Billing & Real-Time Chat
```text
Implement Seller Management, Billing, Real-Time Chat, and Account Settings in `web/`.

Requirements:
1. **Post & Edit Ad (`/sell`, `/my-listings/[id]/edit`):**
   - Enforces 5-slot quota indicator (`active_listing_count / 5`) and blocks if `OVERDUE` invoice exists.
   - Category-specific fields (Smartphone optional IMEI input, Laptop/Electronics specs), area selector, and multi-photo direct upload (up to 8 photos) to `POST /api/v1/listings`.
2. **My Listings (`/my-listings`):**
   - Tabs: Active, Pending Check, Sold, Expired.
   - Actions: Edit, Delete, Renew (`POST .../renew`), Mark as Sold (`POST .../mark-sold` with buyer selector from chat threads), and 24h Undo Sold countdown button (`POST .../undo-sold`).
3. **Seller Billing (`/billing`):**
   - View `DUE` / `OVERDUE` / `PAID` / `WAIVED` invoices, initiate SSLCommerz/bKash checkout (`POST .../checkout`), or submit fee dispute (`POST .../dispute`).
   - Buyer Sale Confirmation prompt banner/modal (`POST /api/v1/sale-confirmations/:id/respond`).
4. **Real-Time Chat (`/chats`, `/chats/[threadId]`):**
   - Socket.IO `/v1` client with automatic reconnect + `afterSeq` message catch-up, typing indicators, read receipts, and clear read-only banners driven by `derivedStatus` (`LOCKED_MODERATION`, `BLOCKED`, `READ_ONLY_LISTING_CLOSED`).
5. **Account & Appeals (`/settings`, `/appeals`):**
   - Active sessions list + logout all, blocked users list, appeals submission (accessible even when suspended/banned), and Step-Up OTP protected Account Deletion (`DELETE /api/v1/account/me`).

Acceptance Criteria:
- End-to-end user flow works in browser against running Express backend: OTP Login → KYC Upload → (Admin Approve) → Post Ad → Chat → Mark Sold → Fee Checkout.
```

---

### Phase 11: Next.js Admin Portal (`admin/`) — `admin.bechakena.com`

#### Prompt 11.1 — Admin Auth (2FA), KYC Queue, Watermarked Viewer & Moderation Workbench
```text
Initialize the `admin/` Next.js (App Router, TypeScript, Tailwind CSS) Admin Portal for `admin.bechakena.com` matching `api-spec.md` Section 9 and `PRD.md` Flows D.1–D.11.

Requirements:
1. **Admin Login (`/login`):** Email + Password + 6-digit TOTP 2FA form (`POST /api/v1/admin/auth/login`), RBAC role context (`ADMIN_SUPPORT`, `ADMIN_KYC_REVIEWER`, `ADMIN_MODERATOR`, `ADMIN_SUPER`).
2. **KYC Review Workbench (`/kyc-queue`):**
   - Atomic Claim button (`POST .../claim`) with 15m lock timer.
   - Secure media viewer fetching 60s signed/watermarked streams (`GET .../media/:side`) with overlay watermark (`adminId + timestamp`) and disabled right-click/caching (`Cache-Control: no-store`).
   - Decision panel: `APPROVE`, `REJECT` (reason code), `REQUEST_RECAPTURE`, `FLAG_FORGERY`, plus NID Dispute queue (`/kyc-disputes`).
3. **Moderation, Strikes, Four-Eyes Bans & Appeals (`/moderation`, `/bans`, `/appeals`, `/invoices`, `/legal`, `/audit-logs`, `/config`):**
   - Case queue with SLA countdown badges (75% warning, 100% breach).
   - User enforcement panel: issue strike, propose permanent NID ban (`enforcement_proposals`), and Four-Eyes Approval queue (hides Approve button if `proposer_id === currentAdminId`).
   - Appeals queue (enforces Segregation of Duties notice if `issued_by_admin_id === currentAdminId`).
   - `ADMIN_SUPER` views: Legal disclosure requests & export, immutable `audit_logs` search, and `app_config` editor.

Acceptance Criteria:
- Admin can log in with 2FA, claim & approve a KYC submission, review a moderation case, and execute a two-admin Four-Eyes ban across two distinct admin accounts.
```

---

## PART III — CI/CD, DEPLOYMENT & LAUNCH READINESS

### Phase 12: CI/CD, Infrastructure Hardening & Pre-Launch Verification

#### Prompt 12.1 — Docker, CI Pipeline, GCP `asia-south1` / Cloudflare Setup & Smoke Tests
```text
Prepare production deployment configs and CI/CD workflows matching `Architecture.md` Sections 6 & 7.

Requirements:
1. Create `backend/Dockerfile` (multi-stage Node 20 Alpine build, non-root user, `sharp` native deps) and `docker-compose.yml` (local dev: MongoDB single-node replica set `rs0` for ACID transactions, Redis, Express API, BullMQ Worker).
2. Create `.github/workflows/ci.yml`: lint, `tsc --noEmit`, unit + ACID/security integration tests (against Mongo RS + Redis services), and Next.js build checks for `web/` and `admin/`.
3. Document Cloudflare WAF rules (rate limiting on `/api/v1/auth/otp/*`, separate DNS for `api.bechakena.com` and `admin.bechakena.com` with IP/Zero-Trust access policy on `admin.bechakena.com`).
4. Create a post-deploy smoke test script (`scripts/smokeTest.ts`) verifying `/health`, `/ready`, `app_config` loaded, `syncIndexes` clean, and `X-API-Version: 1`.

Acceptance Criteria:
- `docker compose up` starts Mongo RS, Redis, Backend API, and Worker cleanly; CI workflow passes end-to-end.
```
