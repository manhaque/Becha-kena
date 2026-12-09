# Becha-Kena — AI Coding Agent Instructions (`agent.md`)

> **Purpose:** This file provides permanent, authoritative instructions for any AI coding agent working on **Becha-Kena**. Read this file before planning, generating, or modifying any code.

---

## 1. Project Overview & Strict Scope

**Becha-Kena** is a **verified-only peer-to-peer (P2P) electronics classifieds platform in Bangladesh** covering **Smartphones, Laptops, and Electronics**.

### What We Are Building
- **Backend-First:** An **Express.js TypeScript Layered Monolith** (`backend/`) backed by **MongoDB Atlas** (Replica Set for ACID transactions), **Managed Redis + BullMQ**, **Socket.IO**, **Cloudflare R2**, **Google Cloud Storage (CMEK)**, **GCP Cloud KMS (`MacSign`)**, **BD Primary+Fallback SMS**, **FCM**, and **SSLCommerz / bKash Merchant** (for seller flat-fee invoices).
- **Frontend:** Two **Next.js (App Router, TypeScript)** applications:
  1. **User App (`web/`):** `bechakena.com` (SSR/RSC discovery + client-side authenticated flows).
  2. **Admin Portal (`admin/`):** `admin.bechakena.com` (isolated origin, 2FA TOTP, RBAC).

### Strictly Out of Scope (NEVER Implement)
- **NO automated e-KYC / Porichoy / Election Commission APIs.** All KYC is **100% Manual Review** by trained admin reviewers.
- **NO buyer-seller item payments or escrow.** Buyers and sellers transact directly offline; platform billing is strictly for **seller flat-fee invoices** after a verified sale.
- **NO managed shipping or courier logistics.**
- **NO non-electronics categories.**

---

## 2. Source-of-Truth Documents

Always consult these workspace files before making design or schema decisions:
1. [PRD.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/PRD.md) — Product requirements, Flows `A.1`–`A.8`, `B.1`–`B.4`, `C.1`–`C.3`, `D.1`–`D.11`, and Notifications `N-01`–`N-26`.
2. [Architecture.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Architecture.md) — Layered monolith structure, infra adapters, security boundaries, sync vs. async flows, deployment topology.
3. [database.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/database.md) — 32-collection overview, partial index rationale, 6 aggregations, and 16 ACID transactions (`T1`–`T16`).
4. [Database-Schema.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Database-Schema.md) — Exact collection names, field names, enums, `$jsonSchema` validators, and index definitions.
5. [api-spec.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/api-spec.md) — `/api/v1` REST & Socket.IO `/v1` contracts, auth scopes, headers, versioning (`426`/`Deprecation`), and error catalog (`400`–`503`).
6. [prompt.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/prompt.md) — Step-by-step, feature-by-feature build sequence (Backend Phases 1–9 → Frontend Phases 10–11 → CI/CD Phase 12).

**Conflict Rule:** If code or a prompt seems ambiguous, `Database-Schema.md` governs DB field/index names, `api-spec.md` governs HTTP/Socket contracts, and `PRD.md` governs business rules. Never invent undocumented fields, endpoints, or error codes.

---

## 3. Architecture & Layer Boundaries

Follow the **Layered Monolith** boundary rules strictly:

```text
presentation/ (routes, controllers, Zod validators, socket handlers)
      ↓
services/     (use-cases, ACID transactions T1–T16, outbox emission)
      ↓
domain/       (pure state machines, error classes, business rules — NO DB/HTTP imports)
      ↓
repositories/ (Mongoose models, queries, transaction helper)
infrastructure/ (R2, GCS CMEK, Cloud KMS, SMS, FCM, Payment, BullMQ, ManualReviewProvider)
```

### Hard Boundary Rules
- **Controllers NEVER import Mongoose models** or execute raw DB queries; they validate with Zod and delegate to `services/`.
- **Domain state machines** (`listingStateMachine`, `deriveChatStatus`, strike ladder) must remain pure, deterministic functions with unit tests.
- **No external e-KYC adapters:** `IKycProvider` must only be implemented by `ManualReviewProvider`.
- **Direct Media Uploads:** Browsers and mobile apps upload KYC images and listing photos **directly** to Express (`api.bechakena.com`). NEVER proxy file uploads through Next.js API Route Handlers (serverless body-size limits).

---

## 4. Non-Negotiable Database & Concurrency Rules

1. **NEVER use `$ne` in MongoDB `partialFilterExpression`.** MongoDB Atlas rejects `$ne` in partial indexes. Always use the explicit boolean flags defined in `Database-Schema.md`:
   - `users`: `phone_active: true`, `nid_active: true`
   - `listing_imei`: `is_live: true`
   - `nid_disputes`: `is_open: true`
2. **NEVER use `sparse: true` on `seller_fee_invoices.gateway_tx_id`.** Use:
   `partialFilterExpression: { gateway_tx_id: { $type: "string" } }`.
3. **ACID Transactions (`T1`–`T16`):** All multi-document mutations (publishing listings, 5-slot cap checks, mark sold / 24h undo, KYC approve/reject, four-eyes ban, appeal overturn, account deletion, payment webhooks, first chat thread) MUST run inside `withTransaction()` (`readConcern: 'snapshot'`, `writeConcern: { w: 'majority' }`) with transient-error retry.
4. **Atomic 5-Slot Cap:** Enforce `users.active_listing_count < 5` atomically inside the `T1` / `T3` / `T11` transaction via conditional `findOneAndUpdate`, never via a separate read-then-write.
5. **Append-Only Audit Logs:** `audit_logs` must never be updated or deleted by application code.
6. **Transactional Outbox:** All side effects other than OTP SMS must be written to `outbox_events` **inside the same ACID transaction** as the state change, then dispatched asynchronously by BullMQ (`outbox-dispatcher`).

---

## 5. Security, Privacy & Domain Invariants

1. **Manual KYC & NID Privacy:**
   - NEVER store raw NID numbers in `users`, `kyc_submissions`, or `banned_nid_hashes`.
   - Compute `nid_hmac` and `phone_hmac` exclusively via **GCP Cloud KMS `MacSign`** (`HMAC_SHA256`) and tag with `key_version`. Store only `nid_last4` for display.
   - Store KYC images **only** in the private **GCS CMEK** bucket (`becha-kyc` project). Serve them to admins **only** via 60s signed URLs or watermarked streams (`adminId + timestamp`) with `Cache-Control: no-store`, and log every view to `audit_logs`.
2. **Public Media Sanitization:**
   - Every listing photo must pass `file-type` magic-byte verification (JPEG/PNG/WebP only), `sharp` EXIF/GPS stripping + re-encoding, and dHash/pHash computation before uploading to **Cloudflare R2**.
3. **Synchronous OTP SMS Only:**
   - `POST /api/v1/auth/otp/request` must call `smsService.sendOtpSync()` synchronously (Primary BD SMS → automatic Fallback BD SMS on timeout/failure). Never log raw OTPs or full phone numbers in production.
4. **Chat Status Precedence:**
   - Always derive effective chat status from `chat_threads.lock_flags[]` in strict order:
     `MODERATION` (`LOCKED_MODERATION`) > `BLOCKED` (`BLOCKED`) > `LISTING_CLOSED` (`READ_ONLY_LISTING_CLOSED`) > `ACTIVE`.
5. **Admin Governance:**
   - Admin login requires **Email + Argon2id Password + TOTP 2FA** and runs on isolated `admin.bechakena.com`.
   - **Four-Eyes Principle:** Permanent NID bans require two distinct admins (`proposer_id !== approver_id` → `409 FOUR_EYES_VIOLATION`).
   - **Segregation of Duties:** An admin cannot decide an appeal for a strike/ban/removal they issued (`reviewer_admin_id !== issued_by_admin_id` → `409 SEGREGATION_VIOLATION`).
6. **API Conventions:**
   - Prefix all REST routes with `/api/v1` and Socket.IO with `/v1`.
   - Return the standard error envelope: `{ "error": { "code", "message", "details", "requestId", "retryable" } }`.
   - Enforce `Idempotency-Key` (24h Redis cache + body SHA-256 check) on mutating routes, `X-Device-Fingerprint` session binding, `X-CSRF-Token` on cookie-authenticated mutations, and `X-App-Version` checks (`426 UNSUPPORTED_APP_VERSION`).

---

## 6. Coding, Logging & Testing Standards

- **TypeScript:** `strict: true`, no `any` in service/domain/presentation layers, explicit return types on exported functions.
- **Validation:** Validate all HTTP params, query strings, bodies, and env vars with **Zod**.
- **Logging:** Use **Pino** with `requestId` correlation; redact `authorization`, `cookie`, `nid_number`, `otp`, `password`, and raw phone numbers.
- **Testing & Verification:**
  - Every new feature must include unit tests (state machines, helpers) and integration/concurrency tests (Supertest + MongoDB Replica Set + Redis).
  - Explicitly test IDOR/authorization boundaries and race conditions (e.g., 5-slot cap, duplicate IMEI, duplicate webhook, Four-Eyes violation).
  - Never report tests or builds as passing unless you actually executed them after your final edit and observed all cases pass.
