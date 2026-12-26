# Becha-Kena — Frontend API Contract Map

> **Source of Truth:** Audited directly from `backend/src/app.ts`, `backend/src/presentation/routes/*.ts`, and `backend/src/services/*.ts`.
> **Base URL:** `http://localhost:4000/api/v1` (prod: `https://api.bechakena.com/api/v1`)
> **Socket.IO Namespace:** `/v1` (`http://localhost:4000/v1`)
> **Common Headers:** `X-App-Version: 1.0.0`, `X-Device-Fingerprint`, `X-Request-Id` (UUID), `X-CSRF-Token` (cookie-authenticated mutations), `Idempotency-Key` (mutating endpoints).
> **Error Envelope:** `{ "error": { "code", "message", "details?", "requestId", "retryable" } }`

---

## 0. Health, Meta & Locations

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `GET` | `/health` or `/api/v1/health` | public | — | `{ status: "ok", service: "becha-kena-api" }` |
| `GET` | `/ready` or `/api/v1/ready` | public | — | `{ status: "ready", db: true, redis: true }` (or `503`) |
| `GET` | `/api/v1` | public | — | `{ service: "becha-kena-api", version: "v1", status: "ok" }` |
| `GET` | `/api/v1/locations` | public | — | `{ locations: [{ _id, city, area, active }] }` |

---

## 1. Auth & Sessions (`/api/v1/auth`)

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `POST` | `/auth/otp/request` | public | `{ phone: "+8801[3-9]xxxxxxxx", purpose: "LOGIN"\|"STEP_UP"\|"PHONE_CHANGE" }` | `{ sent: true, expiresInSeconds: 300 }` |
| `POST` | `/auth/otp/verify` | public | `{ phone, otp (6 digits), platform: "WEB"\|"ANDROID"\|"IOS", displayName?, consents?: [{ docType, version }] }` | `{ needsConsent: true }` **OR** `{ accessToken, refreshToken, sessionId, user: { _id, display_name, verified_first_name, status, active_slot_count } }` + cookies `bk_session`, `bk_refresh` + header `X-CSRF-Token` |
| `GET` | `/auth/csrf` | user | — | `{ csrfToken }` |
| `POST` | `/auth/token/refresh` | public/cookie | `{ refreshToken? }` (or `bk_refresh` cookie) | `{ accessToken, refreshToken }` + refreshed cookies |
| `POST` | `/auth/logout` | user | — | `{ loggedOut: true }` |
| `POST` | `/auth/logout-all` | user | — | `{ loggedOutAll: true }` |
| `GET` | `/auth/sessions` | user | — | `{ sessions: [{ _id, device_id, scope, last_used_at, created_at, expires_at }] }` |
| `DELETE` | `/auth/sessions/:sessionId` | user | — | `{ revoked: true }` |
| `POST` | `/auth/step-up/verify` | user | `{ otp (6 digits) }` | `{ stepUpUntil: number }` |

---

## 2. Account, Public Profile, Devices & Blocks (`/api/v1/account` & `/api/v1/users`)

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `GET` | `/users/:userId/public` | public | — | `{ display_name, verified_first_name, is_verified, member_since, active_listings_count }` *(Added in F0)* |
| `GET` | `/account/me` | user (incl. suspended/banned) | — | `{ user: { _id, phone_number, display_name, verified_first_name, status, active_slot_count, default_city, default_area, suspended_until, suspension_reason, created_at } }` |
| `PATCH` | `/account/me` | user | `{ display_name?, default_city?, default_area? }` | `{ user: { display_name, default_city, default_area } }` |
| `POST` | `/account/devices` | user | `{ fingerprint_hash, platform, fcm_token? }` | `{ device }` |
| `DELETE` | `/account/devices/:deviceId` | user | — | `{ deleted: true }` |
| `GET` | `/account/consents` | user (incl. suspended/banned) | — | `{ consents: [{ _id, user_id, doc_type, version, accepted_at_utc, ip_address, device_id }] }` |
| `GET` | `/account/blocks` | user | — | `{ blocks: [{ _id, blocker_id, blocked_id, created_at }] }` |
| `POST` | `/account/blocks` | user | `{ blocked_user_id }` | `{ blocked: true }` (`201`) |
| `DELETE` | `/account/blocks/:blockedUserId` | user | — | `{ unblocked: true }` |
| `DELETE` | `/account/me` | user + step_up | — | `{ deleted: true }` (or `409` with `details.unpaidInvoices`) |

---

## 3. Notifications (`/api/v1/notifications`) *(Added in F0)*

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `GET` | `/notifications` | user (incl. suspended/banned) | `?limit=&before=` (ObjectId cursor) | `{ items: [{ _id, type, title, body, deep_link, read_at, created_at }], nextCursor: string \| null }` |
| `POST` | `/notifications/read` | user (incl. suspended/banned) | `{ ids?: string[] }` (empty = mark all read) | `{ updated: number }` |

---

## 4. Porichoy e-KYC & NID Disputes (`/api/v1/kyc`)

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `POST` | `/kyc/submissions` | user | `multipart/form-data`: `nid_number`, `submission_type` (`NEW`\|`RESUBMIT`\|`STEP_UP`\|`MIGRATION`\|`DISPUTE`), `typed_full_name`, `typed_dob`, `selfie` (image ≤8 MB) | `{ submissionId, status ("APPROVED"\|"REJECTED"\|"PENDING"), verificationMethod ("PORICHOY"\|"MANUAL_FALLBACK"), rejectReason, submissionType, createdAt }` (`201`) |
| `GET` | `/kyc/submissions/latest` | user | — | `{ submission: { _id, submission_type, verification_method, status, nid_last4, reject_reason, decision_at, created_at, updated_at } }` |
| `POST` | `/kyc/disputes` | user | `multipart/form-data`: `nid_number`, `evidence` (up to 3 images) | `{ disputeId, status, createdAt }` (`201`) |
| `GET` | `/kyc/disputes/latest` | user | — | `{ dispute: { _id, status, is_open, created_at } }` |

---

## 5. Discovery & Listings (`/api/v1/listings`)

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `GET` | `/listings` | public | `?q=&category=&condition=&city=&area=&minPrice=&maxPrice=&sort=newest\|price_asc\|price_desc&page=&limit=` | `{ items: Listing[], page, limit, total }` |
| `GET` | `/listings/mine` | user | `?status=` | `{ listings: Listing[] }` |
| `GET` | `/listings/mine/:listingId` | user (owner only) | — | `{ listing: Listing }` (any status; `403` for non-owners) *(Added in F0)* |
| `GET` | `/listings/:listingId` | public | — | `{ listing: Listing }` (`ACTIVE` & non-expired only; `404` otherwise) |
| `POST` | `/listings` | kyc_verified | `multipart/form-data`: `category`, `title`, `description`, `price_bdt`, `negotiable`, `condition`, `city`, `area`, `imei?`, `specs` (JSON string), `photos` (2–6 images ≤5 MB) | `{ listing: Listing }` (`201`) |
| `PATCH` | `/listings/:listingId` | kyc_verified (owner) | `{ title?, description?, price_bdt?, negotiable? }` | `{ listing: Listing }` |
| `DELETE` | `/listings/:listingId` | user (owner) | — | `{ deleted: true }` |
| `POST` | `/listings/:listingId/renew` | kyc_verified (owner) | — | `{ listing: Listing }` (`EXPIRED` only) |
| `POST` | `/listings/:listingId/mark-sold` | kyc_verified (owner) | `{ buyer_id? }` | `{ listing, invoice }` |
| `POST` | `/listings/:listingId/undo-sold` | kyc_verified (owner) | — | `{ listing }` (within 24h) |

---

## 6. Seller Billing, Sale Confirmations & Webhooks (`/api/v1`)

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `GET` | `/seller/invoices` | user | — | `{ invoices: SellerFeeInvoice[] }` |
| `POST` | `/seller/invoices/:invoiceId/checkout` | user (owner) | `{ provider: "SSLCOMMERZ"\|"BKASH" }` | `{ provider, checkoutUrl, sessionRef }` |
| `POST` | `/seller/invoices/:invoiceId/dispute` | user (owner) | — | `{ invoice }` |
| `GET` | `/sale-confirmations/pending` | user (buyer) | — | `{ items: [{ _id, status, prompted_at, listing: { _id, title, price_bdt, thumb_url } \| null, seller: { _id, display_name } \| null }] }` *(Added in F0)* |
| `POST` | `/sale-confirmations/:confirmationId/respond` | user (buyer) | `{ decision: "CONFIRMED"\|"DECLINED" }` | `{ confirmation }` |
| `POST` | `/webhooks/payments/:provider` | signature | `{ invoiceNumber, gatewayTxId, amountBdt, status: "PAID"\|"FAILED" }` + `X-Webhook-Signature` | `{ processed: true, ... }` |

---

## 7. Chat (`/api/v1`) & Socket.IO `/v1`

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `POST` | `/listings/:listingId/threads` | kyc_verified | — | `{ thread, effectiveStatus }` |
| `GET` | `/chats` | user | — | `{ threads: (ChatThread & { effectiveStatus })[] }` |
| `GET` | `/chats/:threadId/messages` | user (participant) | `?afterSeq=&beforeSeq=&limit=` | `{ thread, messages }` |
| `POST` | `/chats/:threadId/messages` | kyc_verified (participant) | `{ body (1..1000), client_msg_id }` | `{ message, deduplicated, recipientId }` (`201`) |
| `POST` | `/chats/:threadId/read` | user (participant) | — | `{ read: true }` |

**Socket.IO `/v1` Events:**
- Client → Server: `thread:join(threadId, ack)`, `message:send({ threadId, body, clientMsgId }, ack)`, `typing:start(threadId)`, `typing:stop(threadId)`, `thread:read(threadId)`.
- Server → Client: `message:new(message)`, `typing:start({ threadId, userId })`, `typing:stop({ threadId, userId })`, `thread:read({ threadId, userId })`.

---

## 8. Reports & Appeals (`/api/v1`)

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `POST` | `/reports` | user | `{ target_type: "LISTING"\|"USER"\|"CHAT", target_id, reason_code, note? }` | `{ report, caseId }` (`201`) |
| `GET` | `/appeals` | user (incl. suspended/banned) | — | `{ appeals }` |
| `POST` | `/appeals` | user (incl. suspended/banned) | `{ enforcement_type, enforcement_id, statement, evidence_keys? }` | `{ appeal }` (`201`) |

---

## 9. Admin Portal (`/api/v1/admin`)

| Method | Path | Auth | Request Query/Body | Response JSON |
|---|---|---|---|---|
| `POST` | `/admin/auth/login` | public (rate-limited) | `{ email, password, totp_code }` | `{ accessToken, sessionId, admin: { _id, email, full_name, role } }` + `bk_admin_session` cookie |
| `GET` | `/admin/auth/csrf` | admin | — | `{ csrfToken }` |
| `POST` | `/admin/auth/logout` | admin | — | `{ loggedOut: true }` |
| `GET` | `/admin/kyc/queue` | ADMIN_KYC_REVIEWER / ADMIN_MODERATOR / ADMIN_SUPER | — | `{ queue }` |
| `POST` | `/admin/kyc/:submissionId/claim` | ADMIN_KYC_REVIEWER / ADMIN_MODERATOR / ADMIN_SUPER | — | `{ submission }` |
| `GET` | `/admin/kyc/:submissionId/media/:side` | ADMIN_KYC_REVIEWER / ADMIN_MODERATOR / ADMIN_SUPER | `side: selfie\|front\|back\|video` | `{ signedUrl, watermark, expiresInSeconds: 60 }` |
| `POST` | `/admin/kyc/:submissionId/decision` | ADMIN_KYC_REVIEWER / ADMIN_MODERATOR / ADMIN_SUPER | `{ decision: "APPROVE"\|"REJECT"\|"REQUEST_RECAPTURE"\|"FLAG_FORGERY", verified_first_name?, reject_reason? }` | `{ submission }` |
| `GET` | `/admin/kyc/disputes` | ADMIN_KYC_REVIEWER / ADMIN_MODERATOR / ADMIN_SUPER | — | `{ disputes }` |
| `POST` | `/admin/kyc/disputes/:disputeId/resolve` | ADMIN_KYC_REVIEWER / ADMIN_MODERATOR / ADMIN_SUPER | `{ decision: "RESOLVED_TRUE_OWNER"\|"REJECTED" }` | `{ dispute }` |
| `GET` | `/admin/moderation/cases` | ADMIN_MODERATOR / ADMIN_SUPER | — | `{ cases }` |
| `POST` | `/admin/moderation/cases/:caseId/claim` | ADMIN_MODERATOR / ADMIN_SUPER | — | `{ case }` |
| `POST` | `/admin/moderation/cases/:caseId/decision` | ADMIN_MODERATOR / ADMIN_SUPER | `{ decision: "DISMISS"\|"REMOVE_LISTING"\|"ESCALATE", listing_id? }` | `{ case }` |
| `POST` | `/admin/users/:userId/strikes` | ADMIN_MODERATOR / ADMIN_SUPER | `{ case_id, reason_code }` | `{ strike, activeStrikes, suspendedUntil }` (`201`) |
| `GET` | `/admin/enforcement/ban-proposals` | ADMIN_MODERATOR / ADMIN_SUPER | — | `{ proposals }` |
| `POST` | `/admin/enforcement/ban-proposals` | ADMIN_MODERATOR / ADMIN_SUPER | `{ target_user_id, case_id?, justification, type? }` | `{ proposal }` (`201`) |
| `POST` | `/admin/enforcement/ban-proposals/:proposalId/decide` | ADMIN_MODERATOR / ADMIN_SUPER | `{ decision: "APPROVE"\|"REJECT" }` | `{ proposal }` |
| `GET` | `/admin/appeals` | ADMIN_MODERATOR / ADMIN_SUPER | — | `{ appeals }` |
| `POST` | `/admin/appeals/:appealId/decide` | ADMIN_MODERATOR / ADMIN_SUPER | `{ decision: "APPROVED"\|"REJECTED", note }` | `{ appeal }` |
| `POST` | `/admin/invoices/:invoiceId/dispute-decision` | ADMIN_MODERATOR / ADMIN_SUPER | `{ decision: "WAIVED"\|"UPHELD" }` | `{ invoice }` |
| `GET` | `/admin/fraud-signals` | ADMIN_MODERATOR / ADMIN_SUPER | — | `{ signals }` |
| `GET` | `/admin/audit-logs` | ADMIN_SUPER | `?limit=` | `{ logs }` |
| `PATCH` | `/admin/config` | ADMIN_SUPER | `{ key, value }` | `{ config }` |
| `POST` | `/admin/legal-requests` | ADMIN_SUPER | `{ authority, case_ref, target_user_id, scope_fields, legal_signoff_ref }` | `{ legalRequest }` (`201`) |
