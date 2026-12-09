# API Specification: Becha-Kena

> **Base URL:** `https://api.bechakena.com/api/v1`  
> **WebSocket URL:** `wss://api.bechakena.com` (Socket.IO)  
> **Source Specifications:** [PRD.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/PRD.md) (Revision 6) · [Database-Schema.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Database-Schema.md) · [database.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/database.md) · [Architecture.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Architecture.md)

---

## 0. Conventions, Authentication & Common Headers

### 0.1 Authentication Tiers & Scopes
| Auth Level Label | Mechanism | Who Can Call |
| :--- | :--- | :--- |
| `Public` | None | Unauthenticated visitors & any user |
| `Public (Signed Webhook)` | Provider HMAC / IPN signature | Payment Gateway (`SSLCommerz` / `bKash`) |
| `Auth (Any)` | Access JWT (`10m`) + Redis/DB check | Any logged-in user (`UNVERIFIED`, `KYC_PENDING_MANUAL`, `VERIFIED`, `SUSPENDED`, `BANNED` if `APPEAL_ONLY`) |
| `Auth (Non-Banned)` | Access JWT (`scope != APPEAL_ONLY`) | `UNVERIFIED`, `KYC_PENDING_MANUAL`, `VERIFIED`, `SUSPENDED` |
| `Auth (FULL)` | Access JWT (`status == VERIFIED`, `scope == FULL`) | Verified users on a trusted device |
| `Auth (STEPUP_PENDING)` | Access JWT (`scope == STEPUP_PENDING`) | `VERIFIED` users logging in from an unknown device after 30+ days idle |
| `Auth (APPEAL_ONLY)` | Restricted Access JWT (`scope == APPEAL_ONLY`) | `BANNED` users (strictly limited to status, appeals, and NID disputes) |
| `Admin (SUPPORT_ADMIN)` | `admin_sid` HttpOnly cookie (`30m` sliding) + TOTP 2FA + `X-CSRF-Token` + VPN/IP Allowlist | Support Admins & Super Admins |
| `Admin (SUPER_ADMIN)` | Same as above with `role == SUPER_ADMIN` | Super Admins only |

### 0.2 Standard Request Headers
- `Authorization: Bearer <access_jwt>` (optional if `HttpOnly` cookie is sent by browser)
- `Idempotency-Key: <uuid-v4>` (required on state-mutating `POST` endpoints; cached `5m` in Redis)
- `X-Device-Fingerprint: <sha256>` (required on Auth, KYC, Step-Up)
- `X-CSRF-Token: <token>` (required on all mutating `Admin` endpoints)
- `Accept-Language: en | bn` (defaults to `en`)
- `X-App-Version: <semver>` (optional for web, required for mobile apps to enforce minimum supported client version; see **Section 11**)
- `X-Request-Id: <uuid-v4>` (optional client trace ID; echoed in every response & error payload)

### 0.3 Standard Error Response (See Section 12 for Full Catalog)
```json
{
  "error": {
    "code": "LISTING_CLOSED",
    "message": "This listing is no longer available.",
    "request_id": "req_8f91a2c4",
    "timestamp_utc": "2026-12-05T11:55:00Z",
    "details": {}
  }
}
```
Common HTTP Codes: `400` Validation Error · `401` Unauthenticated / Expired Token · `403` Forbidden / Scope or Role Denied · `404` Not Found · `409` Conflict (`LISTING_CLOSED`, `CLAIM_EXPIRED_OR_RESOLVED`, `SLOT_LIMIT`) · `410` Gone / Expired · `413` Payload Too Large · `422` Business Rule Failed (`FEE_OVERDUE`) · `426` Upgrade Required (`CLIENT_UPGRADE_REQUIRED`) · `429` Rate Limited · `502` Upstream Gateway Failure (`SMS_GATEWAY_FAILED`) · `503` Redis Fail-Closed / Service Unavailable.

---

## 1. Auth, OTP & Sessions (Flows A.1, A.6, A.7)

### 1.1 `POST /auth/otp/send`
- **Auth:** `Public` (Multi-layer rate limits: 3/10m & 6/day per phone; 10/10m per IP; CAPTCHA/Turnstile on burst)
- **Headers:** `Idempotency-Key`, `X-Device-Fingerprint`
- **Request Body:**
```json
{
  "phone_number": "+8801711223344",
  "captcha_token": "optional-turnstile-token"
}
```
- **Response (`200 OK`):**
```json
{
  "challenge_id": "otp_ch_91a2",
  "expires_in_seconds": 180,
  "is_new_user": false,
  "requires_terms_consent": false
}
```
- **Errors:** `400 INVALID_PHONE`, `429 OTP_RATE_LIMITED`, `502 SMS_GATEWAY_FAILED` (quota **not** consumed).

### 1.2 `POST /auth/otp/verify`
- **Auth:** `Public`
- **Headers:** `X-Device-Fingerprint`
- **Request Body:**
```json
{
  "challenge_id": "otp_ch_91a2",
  "phone_number": "+8801711223344",
  "otp": "482910",
  "terms_accepted": true,
  "terms_version": "2026-11-01",
  "privacy_version": "2026-11-01"
}
```
- **Response (`200 OK`):** Sets `HttpOnly` `access_token` (`10m`) & `refresh_token` (`30d`) cookies.
```json
{
  "user": {
    "id": "674b1a2c9e1f000000000001",
    "status": "VERIFIED",
    "scope": "FULL",
    "display_name": "Tanvir Ahmed",
    "verified_first_name": "Tanvir"
  },
  "access_token": "eyJhbGciOi...",
  "requires_step_up": false
}
```
  *(If `BANNED`, returns `status: "BANNED"`, `scope: "APPEAL_ONLY"` with restricted token. If unrecognized device after 30+ days idle, returns `scope: "STEPUP_PENDING"`, `requires_step_up: true`.)*
- **Errors:** `400 INVALID_OTP` (locks 15m after 5 wrong tries), `400 TERMS_REQUIRED`, `410 OTP_EXPIRED`.

### 1.3 `POST /auth/refresh`
- **Auth:** `Public (Valid HttpOnly refresh_token cookie or body.refresh_token)`
- **Request Body:** `{ "refresh_token": "optional-for-mobile" }`
- **Response (`200 OK`):** Rotates refresh token (`sessions.family_id`) and issues fresh `access_token`.
- **Errors:** `401 TOKEN_REVOKED` (reuse of rotated token revokes entire `family_id`).

### 1.4 `POST /auth/logout`
- **Auth:** `Auth (Any)`
- **Request Body:** `{ "all_devices": false }`
- **Response (`200 OK`):** `{ "logged_out": true }` (revokes `sessions` row(s) in MongoDB + Redis cache).

### 1.5 `POST /auth/consents`
- **Auth:** `Auth (Any)`
- **Request Body:** `{ "doc_type": "TERMS", "version": "2026-12-01" }`
- **Response (`201 Created`):** `{ "recorded_at_utc": "2026-12-05T11:50:00Z" }`

---

## 2. Account, Settings, Blocks & Deletion (Flows A.5, A.6)

### 2.1 `GET /account/status`
- **Auth:** `Auth (Any)` *(including `APPEAL_ONLY` and `SUSPENDED_READONLY`)*
- **Response (`200 OK`):**
```json
{
  "status": "BANNED",
  "scope": "APPEAL_ONLY",
  "suspension_reason": null,
  "suspended_until": null,
  "ban_reason": "CONFIRMED_SCAM",
  "can_appeal": true,
  "recycled_sim_help_url": "/kyc/disputes"
}
```

### 2.2 `GET /account/me`
- **Auth:** `Auth (Non-Banned)`
- **Response (`200 OK`):**
```json
{
  "id": "674b1a2c9e1f000000000001",
  "phone_number": "+88017****3344",
  "display_name": "Tanvir Ahmed",
  "verified_first_name": "Tanvir",
  "status": "VERIFIED",
  "active_slot_count": 1,
  "max_active_slots": 5,
  "default_city": "Dhaka",
  "default_area": "Dhanmondi",
  "has_overdue_fee": false,
  "unread_notifications": 2
}
```

### 2.3 `PATCH /account/me`
- **Auth:** `Auth (FULL)`
- **Request Body:** `{ "display_name": "Tanvir A.", "default_city": "Dhaka", "default_area": "Mirpur" }` *(blocks brand/staff impersonation, URLs, or phone numbers in `display_name`)*
- **Response (`200 OK`):** `{ "updated": true, "display_name": "Tanvir A." }`

### 2.4 `POST /account/phone/send-otp` & `POST /account/phone/verify`
- **Auth:** `Auth (FULL)`
- **Headers:** `Idempotency-Key`
- **Request Body (`send-otp`):** `{ "new_phone_number": "+8801811223344" }`
- **Request Body (`verify`):** `{ "challenge_id": "otp_ch_...", "new_phone_number": "+8801811223344", "otp": "123456", "revoke_other_sessions": true }`
- **Response (`200 OK`):** `{ "phone_number": "+88018****3344", "rebound": true }`
- **Errors:** `409 PHONE_IN_USE`.

### 2.5 `GET /account/blocks`
- **Auth:** `Auth (FULL)`
- **Response (`200 OK`):** `{ "items": [{ "user_id": "...", "display_name": "Rahim", "blocked_at": "2026-12-01T10:00:00Z" }] }`

### 2.6 `POST /users/:userId/block` & `DELETE /users/:userId/block`
- **Auth:** `Auth (FULL)`
- **Path Params:** `userId` (ObjectId)
- **Request Body:** `{}` (empty)
- **Response (`200 OK`):** `{ "blocked": true }` / `{ "blocked": false, "chat_reopened": true }` *(reopens `ChatThread` only if zero mutual blocks remain and listing is `ACTIVE`)*.

### 2.7 `GET /account/export`
- **Auth:** `Auth (Non-Banned)`
- **Response (`200 OK`):** JSON bundle of user profile, listings, chat threads/messages, consents, and invoices.

### 2.8 `POST /account/delete`
- **Auth:** `Auth (UNVERIFIED | KYC_PENDING_MANUAL | FULL)` *(blocked for `SUSPENDED`)*
- **Request Body:** `{ "confirm_otp_challenge_id": "otp_ch_...", "otp": "654321" }`
- **Response (`200 OK`):** `{ "deleted": true }` *(runs T13 ACID transaction: closes ads/chats, revokes sessions, purges PII/NID ref, retains `strikes.nid_hash` only if strike in last 12m)*.
- **Errors:** `409 DELETION_BLOCKED_OPEN_CASE` | `409 DELETION_BLOCKED_UNPAID_INVOICE` | `403 SUSPENDED_CANNOT_DELETE`.

---

## 3. Manual KYC, Step-Up & NID Disputes (Flows A.3, A.4, A.7, A.8)

### 3.1 `POST /kyc/consent`
- **Auth:** `Auth (UNVERIFIED | STEPUP_PENDING | FULL for MIGRATION | Any for DISPUTE)`
- **Headers:** `X-Device-Fingerprint`
- **Request Body:** `{ "submission_type": "NEW", "kyc_consent_version": "2026-11-01", "accepted": true }`
- **Response (`201 Created`):**
```json
{
  "challenge_code": "4821",
  "challenge_expires_at": "2026-12-05T12:00:00Z"
}
```
- **Errors:** `409 KYC_ALREADY_PENDING`, `429 KYC_LOCKED_30D` (3 rejections in 30d or 6 lifetime).

### 3.2 `POST /kyc/media`
- **Auth:** `Auth (Any)`
- **Request (`multipart/form-data`):** `kind` (`FRONT` | `BACK` | `VIDEO`), `file` (JPEG/PNG/WebP `<=5MB` for photos; MP4/WebM `<=15MB` & `3-5s` for video; EXIF stripped on photos; stored in GCP Private Bucket `temp/`).
- **Response (`201 Created`):** `{ "object_key": "kyc/temp/u1/front_91a.jpg" }`
- **Errors:** `400 INVALID_MEDIA_TYPE_OR_DURATION`, `413 FILE_TOO_LARGE`.

### 3.3 `POST /kyc/submissions`
- **Auth:** `Auth (UNVERIFIED | STEPUP_PENDING | FULL for MIGRATION)`
- **Headers:** `Idempotency-Key`, `X-Device-Fingerprint`
- **Request Body:**
```json
{
  "submission_type": "NEW",
  "full_name": "Tanvir Ahmed",
  "nid_number": "19982612345678901",
  "dob": "1998-05-14",
  "front_key": "kyc/temp/u1/front_91a.jpg",
  "back_key": "kyc/temp/u1/back_91a.jpg",
  "video_key": "kyc/temp/u1/video_91a.mp4",
  "challenge_code": "4821"
}
```
- **Response (`201 Created`):** *(Identical generic response even if HMAC flags `DUPLICATE_NID` or `BANNED_NID` — anti-enumeration)*
```json
{
  "submission_id": "6750a1...",
  "status": "PENDING",
  "user_status": "KYC_PENDING_MANUAL",
  "estimated_sla_hours": 24
}
```
- **Errors:** `400 INVALID_NID_FORMAT`, `400 UNDERAGE_USER` (<18 in `Asia/Dhaka`), `400 CHALLENGE_EXPIRED_OR_MISMATCH`, `429 KYC_SUBMISSION_CAP`.

### 3.4 `GET /kyc/submissions/current`
- **Auth:** `Auth (Any)`
- **Response (`200 OK`):**
```json
{
  "submission_id": "6750a1...",
  "status": "RECAPTURE_REQUESTED",
  "reject_reason": "NID back barcode is blurry",
  "recapture_deadline": "2026-12-12T11:50:00Z",
  "rejections_last_30d": 0,
  "lifetime_rejections": 0
}
```

### 3.5 `POST /kyc/disputes`
- **Auth:** `Auth (Any incl. APPEAL_ONLY)`
- **Headers:** `Idempotency-Key`, `X-Device-Fingerprint`
- **Request Body:** `{ "nid_number": "...", "dob": "1998-05-14", "front_key": "...", "back_key": "...", "video_key": "...", "challenge_code": "4821", "evidence_keys": ["..."] }`
- **Response (`201 Created`):** `{ "dispute_id": "6750b2...", "message": "We received your report." }` *(anti-enumeration)*.

### 3.6 `GET /account/pending-intent` & `DELETE /account/pending-intent`
- **Auth:** `Auth (FULL)`
- **Response (`200 OK`):** `{ "action": "MESSAGE_SELLER", "listing_id": "674b2b3d9e1f000000000010", "listing_available": true }`

---

## 4. Public Discovery & Locations (Flows B.1, B.2)

### 4.1 `GET /locations`
- **Auth:** `Public`
- **Response (`200 OK`):** `{ "cities": [{ "city": "Dhaka", "areas": ["Dhanmondi", "Mirpur", "Uttara", "Gulshan"] }] }`

### 4.2 `GET /listings`
- **Auth:** `Public`
- **Query Params:** `q` (max 100 chars), `category` (`SMARTPHONES` | `LAPTOPS` | `ELECTRONICS`), `city`, `area`, `min_price` (`>=0`), `max_price` (`>=min_price`), `condition`, `sort` (`newest` | `price_asc` | `price_desc`), `cursor` (`searchAfter` token), `limit` (`1..40`, default `20`).
- **Response (`200 OK`):**
```json
{
  "items": [
    {
      "id": "674b2b3d9e1f000000000010",
      "title": "Dell XPS 13 9310 i7 16GB 512GB",
      "price_bdt": 98000,
      "negotiable": true,
      "condition": "GOOD",
      "category": "LAPTOPS",
      "city": "Dhaka",
      "area": "Dhanmondi",
      "thumb_url": "https://cdn.bechakena.com/listings/010/1_t.webp",
      "seller": { "verified_first_name": "Tanvir", "verified_badge": true },
      "published_at": "2026-11-30T08:00:00Z"
    }
  ],
  "next_cursor": "eyJzZWFyY2h..."
}
```

### 4.3 `GET /listings/:listingId`
- **Auth:** `Public` *(re-reads MongoDB directly to avoid Atlas Search lag)*
- **Response (`200 OK`):** Full listing detail, photos, category `specs`, `edited_after_chat` flag, `seller.verified_first_name`, `seller.verified_badge`, and `is_blocked_pair` (if authenticated).
- **Errors:** `404 LISTING_NOT_FOUND` (if `REMOVED_BY_ADMIN` / `DELETED` / `DRAFT` for non-owner).

---

## 5. Seller Listings & Lifecycle (Flows C.1, C.2)

### 5.1 `POST /listings/photos`
- **Auth:** `Auth (FULL)`
- **Request (`multipart/form-data`):** `photo` (JPEG/PNG/WebP, `<=5MB`, `>=600x600px`; server strips EXIF GPS, converts to WebP, stores under R2 `temp/`).
- **Response (`201 Created`):** `{ "r2_key": "temp/010/1.webp", "url": "...", "thumb_url": "..." }`

### 5.2 `POST /listings`
- **Auth:** `Auth (FULL)` *(also allows `KYC_PENDING_MANUAL` **only** when `status == "DRAFT"`)*
- **Headers:** `Idempotency-Key`
- **Request Body:**
```json
{
  "status": "PENDING_CHECK",
  "category": "SMARTPHONES",
  "title": "Samsung Galaxy S23 Ultra 256GB Official",
  "description": "Used 8 months, no scratch, full box and original cable included.",
  "price_bdt": 88000,
  "negotiable": true,
  "condition": "LIKE_NEW",
  "city": "Dhaka",
  "area": "Dhanmondi",
  "specs": {
    "brand": "Samsung",
    "model": "Galaxy S23 Ultra",
    "storage": "256GB",
    "ram": "12GB",
    "box_charger_included": true,
    "imei": "356938035643809"
  },
  "photo_keys": ["temp/010/1.webp", "temp/010/2.webp"]
}
```
- **Response (`201 Created`):** `{ "id": "674b2b3d...", "status": "PENDING_CHECK", "slot_held": true }`
- **Errors:** `409 SLOT_LIMIT` (5 active slots used), `422 FEE_OVERDUE`, `400 INVALID_IMEI_LUHN`, `400 DUPLICATE_AD`.

### 5.3 `GET /listings/mine`
- **Auth:** `Auth (FULL | SUSPENDED_READONLY)`
- **Query Params:** `status` (optional filter)
- **Response (`200 OK`):** Seller's own listings with `status`, `reject_reason`, `reject_retries`, `expires_at`, and `has_chats`.

### 5.4 `PATCH /listings/:listingId`
- **Auth:** `Auth (FULL)`
- **Request Body:** `ListingEditPayload` (`price_bdt`, `negotiable`, `description`, `photo_keys`, `city`, `area`).
- **Response (`200 OK`):** `{ "id": "...", "status": "PENDING_CHECK", "edited_after_chat": true }`
- **Errors:** `403 NOT_LISTING_OWNER`, `400 IMMUTABLE_FIELDS_LOCKED_AFTER_CHAT` (cannot change `category`, `specs`, or `condition` once `has_chats == true`).

### 5.5 `POST /listings/:listingId/resubmit`
- **Auth:** `Auth (FULL)`
- **Response (`200 OK`):** `{ "status": "PENDING_CHECK", "reject_retries": 1 }`
- **Errors:** `409 MAX_RESUBMIT_RETRIES_REACHED` (`reject_retries >= 2`).

### 5.6 `POST /listings/:listingId/sold`
- **Auth:** `Auth (FULL)`
- **Headers:** `Idempotency-Key`
- **Request Body:** `{ "sold_to_user_id": "674b1a2c9e1f000000000002" }` *(optional; must be a chat participant on this listing)*
- **Response (`200 OK`):** *(Runs T2 ACID transaction)*
```json
{
  "listing_status": "SOLD",
  "invoice": {
    "invoice_id": "674b9f01...",
    "invoice_number": "BK-2026-000001",
    "base_bdt": 100,
    "vat_bdt": 15,
    "total_bdt": 115,
    "status": "PENDING",
    "due_at": "2026-12-12T12:00:00Z"
  }
}
```
- **Errors:** `503 FEE_NOT_CONFIGURED` (if `app_config.flat_fee_bdt` is unset), `400 INVALID_SOLD_TO_BUYER`.

### 5.7 `POST /listings/:listingId/undo-sold`
- **Auth:** `Auth (FULL)`
- **Headers:** `Idempotency-Key`
- **Response (`200 OK`):** `{ "listing_status": "ACTIVE", "invoice_action": "VOIDED" }` *(or `"CREDIT_ISSUED"`, or `"EXPIRED"` if no free slot / past TTL)*.
- **Errors:** `409 UNDO_WINDOW_EXPIRED` (>24h).

### 5.8 `POST /listings/:listingId/renew`
- **Auth:** `Auth (FULL)`
- **Headers:** `Idempotency-Key`
- **Response (`200 OK`):** `{ "status": "ACTIVE", "expires_at": "2027-01-04T12:00:00Z" }`
- **Errors:** `409 SLOT_LIMIT`, `422 FEE_OVERDUE`.

### 5.9 `DELETE /listings/:listingId`
- **Auth:** `Auth (FULL)`
- **Response (`200 OK`):** `{ "status": "DELETED_BY_SELLER", "buyer_prompts_sent": 2 }`

---

## 6. Direct Chat & Buyer Sale Confirmation (Flows B.3, C.2, C.3)

### 6.1 `POST /chats`
- **Auth:** `Auth (FULL)`
- **Headers:** `Idempotency-Key`
- **Request Body:** `{ "listing_id": "674b2b3d9e1f000000000010" }`
- **Response (`200 OK` / `201 Created`):** *(Runs T14 if new; sets `listings.has_chats = true`)*
```json
{
  "thread_id": "6750c1...",
  "derived_status": "ACTIVE",
  "lock_flags": [],
  "listing_snapshot": { "title": "Dell XPS 13 9310", "price_bdt": 98000, "thumb_url": "...", "condition": "GOOD" },
  "safety_banner": "Never send advance payments to strangers. Meet in a safe public place and inspect the item first."
}
```
- **Errors:** `409 LISTING_CLOSED`, `403 USER_BLOCKED`, `400 CANNOT_CHAT_OWN_LISTING`.

### 6.2 `GET /chats`
- **Auth:** `Auth (FULL | SUSPENDED_READONLY)`
- **Response (`200 OK`):** List of threads sorted by `last_message_at DESC` with `unread_count`, `derived_status`, `lock_flags[]`, `counterparty.verified_first_name`, and `listing_snapshot`.

### 6.3 `GET /chats/:threadId/sync`
- **Auth:** `Auth (FULL | SUSPENDED_READONLY)` *(IDOR: `auth.user_id IN [buyer_id, seller_id]`)*
- **Query Params:** `since` (last `message_id`), `limit` (default `50`)
- **Response (`200 OK`):** `{ "derived_status": "ACTIVE", "lock_flags": [], "messages": [...] }`

### 6.4 `POST /chats/:threadId/messages`
- **Auth:** `Auth (FULL)`
- **Headers:** `Idempotency-Key`
- **Request Body:** `{ "body": "Is this still available for meetup at Dhanmondi 27?" }` *(1–1000 trimmed chars, plain text only; rate limit `<=10 msg/min`)*
- **Response (`201 Created`):** `{ "id": "6750d1...", "body": "...", "created_at": "2026-12-05T12:05:00Z" }`
- **Errors:** `409 LISTING_CLOSED`, `403 THREAD_LOCKED` (`BLOCKED` or `LOCKED_MODERATION`), `429 CHAT_RATE_LIMITED` (60s cooldown).

### 6.5 `POST /chats/:threadId/read`
- **Auth:** `Auth (FULL)`
- **Request Body:** `{ "up_to_message_id": "6750d1..." }`
- **Response (`200 OK`):** `{ "marked_count": 3 }`

### 6.6 `POST /sale-confirmations/:listingId/respond`
- **Auth:** `Auth (FULL)` *(only buyers in `sale_confirmations` with status `PROMPTED`)*
- **Headers:** `Idempotency-Key`
- **Request Body:** `{ "answer": "YES" }` (`YES` | `NO`)
- **Response (`200 OK`):** `{ "recorded": true, "status": "CONFIRMED" }` *(First `YES` runs T15: creates seller flat-fee invoice & sends `N-26`)*
- **Errors:** `409 ALREADY_CONFIRMED_OR_EXPIRED`.

### 6.7 Socket.IO Events (`wss://api.bechakena.com`)
- **Handshake Auth:** Sends `access_token` cookie or `auth: { token }`. Express validates JWT + Redis `user_status == VERIFIED` (falls back to MongoDB on cache miss; fails closed `503` if Redis down).
- **Client → Server:** `thread:join` (`{ thread_id }`, checks participant IDOR), `thread:focus` (`{ thread_id, focused: boolean }` — suppresses `N-08` push while focused).
- **Server → Client:** `message:new`, `thread:locked` (`{ thread_id, derived_status, lock_flags }`), `session:revoked` (followed by immediate `disconnectSockets(true)`).

---

## 7. Reports & Appeals (Flows B.4, D.6)

### 7.1 `POST /reports`
- **Auth:** `Auth (FULL)` *(disabled for `UNVERIFIED`)*
- **Headers:** `Idempotency-Key`
- **Request Body:**
```json
{
  "target_type": "LISTING",
  "target_id": "674b2b3d9e1f000000000010",
  "reason_code": "ADVANCE_PAYMENT_SCAM",
  "note": "Seller asked for 2000 BDT bKash advance before meetup."
}
```
- **Response (`201 Created`):** `{ "report_id": "6750e1...", "case_id": "6750e0...", "offer_block": true }`
- **Errors:** `409 DUPLICATE_REPORT_24H`, `403 REPORTING_RESTRICTED` (3 bad-faith reports in 90d).

### 7.2 `POST /appeals/evidence`
- **Auth:** `Auth (FULL | SUSPENDED_READONLY | APPEAL_ONLY)`
- **Request (`multipart/form-data`):** `file` (JPEG/PNG/PDF, `<=5MB`, max 3 files per appeal; malware-scanned & EXIF-stripped -> GCP Private Bucket).
- **Response (`201 Created`):** `{ "evidence_key": "appeals/u1/ev_1.jpg" }`

### 7.3 `POST /appeals`
- **Auth:** `Auth (FULL | SUSPENDED_READONLY | APPEAL_ONLY)`
- **Headers:** `Idempotency-Key`
- **Request Body:**
```json
{
  "enforcement_type": "FEE_INVOICE",
  "enforcement_id": "674b9f019e1f000000000099",
  "statement": "The buyer never showed up and the item was not sold.",
  "evidence_keys": ["appeals/u1/ev_1.jpg"]
}
```
- **Response (`201 Created`):** `{ "appeal_id": "6750f1...", "status": "OPEN" }`
- **Errors:** `409 APPEAL_ALREADY_FILED`, `410 APPEAL_WINDOW_EXPIRED` (>90d, or >7d for `FEE_INVOICE`).

### 7.4 `GET /appeals/mine`
- **Auth:** `Auth (Any)`
- **Response (`200 OK`):** List of user's appeals with `status` and `decision_note`.

---

## 8. Seller Flat-Fee Billing & Notifications (Flows C.2, A.5)

### 8.1 `GET /billing/invoices`
- **Auth:** `Auth (FULL | SUSPENDED_READONLY)`
- **Query Params:** `status` (`PENDING` | `PAID` | `VOIDED` | `OVERDUE`)
- **Response (`200 OK`):** `{ "items": [{ "id": "...", "invoice_number": "BK-2026-000001", "base_bdt": 100, "vat_bdt": 15, "total_bdt": 115, "status": "PENDING", "due_at": "..." }] }`

### 8.2 `POST /billing/invoices/:invoiceId/checkout`
- **Auth:** `Auth (FULL)`
- **Headers:** `Idempotency-Key`
- **Request Body:** `{ "provider": "SSLCOMMERZ" }` (`SSLCOMMERZ` | `BKASH`)
- **Response (`200 OK`):** `{ "checkout_url": "https://sandbox.sslcommerz.com/gw/...", "invoice_id": "..." }`
- **Errors:** `409 INVOICE_NOT_PAYABLE` (already `PAID` or `VOIDED`).

### 8.3 `GET /billing/credits`
- **Auth:** `Auth (FULL)`
- **Response (`200 OK`):** `{ "available_credits": 1, "items": [...] }`

### 8.4 `POST /webhooks/payments/:provider`
- **Auth:** `Public (Signed Webhook — Provider HMAC / IPN Verified)`
- **Request Body:** Provider-specific IPN payload (`invoice_id`, `gateway_tx_id`, `amount_bdt`, `status`, `signature`).
- **Response (`200 OK`):** `{ "received": true }` *(Runs T12 idempotently on `gateway_tx_id`; duplicate payment grants `seller_fee_credits`)*.
- **Errors:** `401 INVALID_WEBHOOK_SIGNATURE`.

### 8.5 `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all`
- **Auth:** `Auth (Non-Banned)`
- **Response (`200 OK`):** Paginated 90-day In-App Inbox items (`type`, `title`, `body`, `deep_link`, `read_at`, `created_at`).

---

## 9. Admin Portal APIs (Flows D.1–D.11 `[Proposed, not in PRD]`)

### 9.1 Admin Auth & 2FA (Flow D.1)
- **`POST /admin/auth/login`** — `Auth: Admin Public (IP Allowlist/VPN)`
  - Body: `{ "email": "admin@bechakena.com", "password": "..." }`
  - Response (`200 OK`): `{ "pre_2fa_token": "...", "requires_totp": true }` (locks 30m after 5 failures + alerts `E9` `N-19`).
- **`POST /admin/auth/2fa/verify`** — `Auth: Pre-2FA Token`
  - Body: `{ "pre_2fa_token": "...", "totp_code": "123456" }`
  - Response (`200 OK`): Sets `HttpOnly; SameSite=Strict` `admin_sid` cookie (`30m` sliding) + returns `{ "csrf_token": "...", "role": "SUPPORT_ADMIN" }`.
- **`POST /admin/auth/logout`** — `Auth: Admin (SUPPORT_ADMIN)` — Revokes `admin_sid` & releases active 15m queue claims.

### 9.2 Manual KYC Review Queue (Flow D.2)
- **`POST /admin/kyc/claim-next`** — `Auth: Admin (SUPPORT_ADMIN)` · `X-CSRF-Token`
  - Body: `{ "submission_type": "NEW" }` (optional filter; `DISPUTE` requires `SUPER_ADMIN`)
  - Response (`200 OK`): Returns `KycReviewPackage` (15m atomic lock, recusal enforced, **60s GCP signed URLs** for NID front/back + video, watermark meta; logs `KYC_RECORD_VIEWED`).
- **`POST /admin/kyc/:submissionId/decide`** — `Auth: Admin (SUPPORT_ADMIN)` · `X-CSRF-Token`
  - Body:
  ```json
  {
    "action": "APPROVE",
    "checklist": {
      "card_genuine": true, "card_matches_video": true, "face_matches_card": true,
      "code_spoken": true, "fields_match": true, "age_18_plus": true, "year_prefix_valid": true
    },
    "admin_confirmed_fields": { "full_name": "Tanvir Ahmed", "nid_number": "19982612345678901", "dob": "1998-05-14" },
    "reason_code": null
  }
  ```
  *(Actions: `APPROVE` | `REJECT` | `RECAPTURE` | `SUSPECTED_FORGERY`)*
  - Response (`200 OK`): `{ "decided": true, "user_status": "VERIFIED" }`
  - Errors: `409 CLAIM_EXPIRED_OR_RESOLVED`, `409 NID_UNAVAILABLE` (duplicate active NID), `409 BANNED_NID_ESCALATED`.

### 9.3 Listing Moderation (Flow D.3)
- **`POST /admin/listings/claim-next`** — `Auth: Admin (SUPPORT_ADMIN)` · `X-CSRF-Token` -> Returns `FLAGGED_REVIEW` listing + seller verification date (no raw NID photos).
- **`POST /admin/listings/:listingId/decide`** — `Auth: Admin (SUPPORT_ADMIN)` · `X-CSRF-Token`
  - Body: `{ "action": "REMOVE", "reason_code": "SUSPECTED_STOLEN", "issue_strike": true }` (`APPROVE` | `REMOVE`)
  - Response (`200 OK`): `{ "listing_status": "REMOVED_BY_ADMIN" }`

### 9.4 Grouped Reports, Chat Audit & Suspensions (Flows D.4, D.4a, D.5)
- **`POST /admin/cases/claim-next`** — `Auth: Admin (SUPPORT_ADMIN)` *(Super Admin also claims `ESCALATED_SUPER_ADMIN`)* · `X-CSRF-Token` -> Returns grouped `moderation_cases` + `reports[]`.
- **`GET /admin/cases/:caseId/chat/:threadId`** — `Auth: Admin (SUPPORT_ADMIN)` -> Returns only the linked thread's messages and writes `CHAT_VIEWED` to `audit_logs`.
- **`POST /admin/cases/:caseId/decide`** — `Auth: Admin (SUPPORT_ADMIN)` · `X-CSRF-Token`
  - Body: `{ "action": "SUSPEND", "duration_days": 14, "reason_code": "HARASSMENT", "note": "...", "bad_faith_reporter_ids": [] }` (`DISMISS` | `WARN` | `REMOVE_LISTING` | `SUSPEND` | `ESCALATE_BAN`)
  - Response (`200 OK`): `{ "case_status": "ACTION_TAKEN" }`

### 9.5 Four-Eyes Permanent Bans & Appeals (Flows D.5, D.6)
- **`POST /admin/proposals`** — `Auth: Admin (SUPER_ADMIN)` · `X-CSRF-Token`
  - Body: `{ "type": "PERMANENT_BAN", "target_user_id": "...", "case_id": "...", "justification": "..." }` (`PERMANENT_BAN` | `BAN_OVERTURN`)
  - Response (`201 Created`): `{ "proposal_id": "...", "expires_at": "+24h" }`
- **`POST /admin/proposals/:proposalId/approve`** — `Auth: Admin (SUPER_ADMIN)` · `X-CSRF-Token` *(enforces `approver_id != proposer_id`)*
  - Body: `{ "decision": "APPROVE" }` (`APPROVE` | `REJECT`)
  - Response (`200 OK`): `{ "executed": true }` *(runs T7 or T8)*.
- **`POST /admin/appeals/claim-next`** — `Auth: Admin (SUPPORT_ADMIN)` *(excludes `issued_by_admin_id == self`; `PERMANENT_BAN` appeals restricted to `SUPER_ADMIN`)*.
- **`POST /admin/appeals/:appealId/decide`** — `Auth: Admin (SUPPORT_ADMIN | SUPER_ADMIN)` · `X-CSRF-Token`
  - Body: `{ "decision": "APPROVE", "decision_note": "Valid proof provided." }` (`APPROVE` | `REJECT`)

### 9.6 Identity Disputes, Legal Disclosures, Dashboard, Audit & Config (Flows D.7–D.11)
- **`POST /admin/disputes/:disputeId/decide`** — `Auth: Admin (SUPER_ADMIN)` · `X-CSRF-Token` -> `{ "decision": "RESOLVED_TRUE_OWNER" | "REJECTED", "note": "..." }`
- **`POST /admin/users/:userId/release-phone`** — `Auth: Admin (SUPER_ADMIN)` · `X-CSRF-Token` -> Sets `phone_active: false`, `phone_released_at: now` (recycled SIM reset).
- **`GET /admin/dashboard/fraud-signals`** — `Auth: Admin (SUPPORT_ADMIN)` -> Returns open `fraud_signals` + queue SLA health.
- **`GET /admin/audit-logs`** & **`GET /admin/audit-logs/export`** — `Auth: Admin (SUPPORT_ADMIN sees own only; SUPER_ADMIN sees all + CSV)`.
- **`POST /admin/legal-requests`**, **`POST /admin/legal-requests/:id/approve`**, **`POST /admin/legal-requests/:id/export`** — `Auth: Admin (SUPER_ADMIN)` · `X-CSRF-Token` (dual Super Admin + legal sign-off; writes `LEGAL_DISCLOSURE`).
- **`GET /admin/config`** & **`PATCH /admin/config`** — `Auth: Admin (SUPER_ADMIN)` · `X-CSRF-Token` -> Sets `flat_fee_bdt`, `vat_percent`, caps (writes `CONFIG_CHANGED`).
- **`POST /admin/users`**, **`POST /admin/users/:adminId/deactivate`**, **`POST /admin/users/:adminId/reset-2fa`** — `Auth: Admin (SUPER_ADMIN)` · `X-CSRF-Token`.

---

## 10. Auth Requirement Quick Summary

| Endpoint Group | Auth Required? | Required Role / Scope |
| :--- | :---: | :--- |
| `POST /auth/otp/*`, `POST /auth/refresh`, `GET /locations`, `GET /listings*` | **No** | `Public` |
| `POST /webhooks/payments/:provider` | **Gateway Sig** | HMAC / IPN verified |
| `GET /account/status`, `POST /kyc/disputes`, `POST /appeals*` | **Yes** | `Auth (Any incl. APPEAL_ONLY)` |
| `GET /account/me`, `GET /notifications*`, `GET /account/export` | **Yes** | `Auth (Non-Banned)` |
| `POST /kyc/consent`, `POST /kyc/media`, `POST /kyc/submissions` | **Yes** | `UNVERIFIED` / `STEPUP_PENDING` / `FULL` (migration) |
| `POST /listings*`, `POST /chats*`, `POST /reports`, `POST /billing/*`, `POST /sale-confirmations/*` | **Yes** | `Auth (FULL)` (`VERIFIED` + trusted device) |
| `/admin/kyc/*`, `/admin/listings/*`, `/admin/cases/*`, `/admin/appeals/*` (L1), `/admin/dashboard/*` | **Yes** | `Admin (SUPPORT_ADMIN)` + 2FA + CSRF |
| `/admin/proposals/*`, `/admin/disputes/*`, `/admin/legal-requests/*`, `/admin/config`, `/admin/users*` | **Yes** | `Admin (SUPER_ADMIN)` + 2FA + CSRF |

---

## 11. API Version Control & Lifecycle Policy

### 11.1 Versioning Strategy
- **URI Major Versioning:** All REST endpoints use a major version prefix (`/api/v1/...`). Breaking changes increment the major version (`/api/v2/...`) while keeping `/api/v1` running during the deprecation window.
- **Socket.IO Namespace Versioning:** Real-time chat connects on `/v1` namespace (or default `/` with `auth.protocol_version: 1`) so breaking payload changes can run side by side.
- **Webhook Versioning:** Payment webhooks (`/webhooks/payments/:provider`) are pinned per provider contract and routed internally by provider signature/payload version.
- **Spec Document Metadata:** Tracked via SemVer (`Spec Version: 1.0.0`) aligned with [PRD.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/PRD.md) Revision 6.

### 11.2 Backward-Compatible vs. Breaking Changes
| Change Type | Examples | Version Bump |
| :--- | :--- | :---: |
| **Non-Breaking (Allowed in `v1`)** | Adding optional request fields, adding new response fields, adding new endpoints, adding new enum values that clients treat safely | Minor / Patch (stay on `/api/v1`) |
| **Breaking (Requires `v2`)** | Removing/renaming fields, changing field data types, tightening validation on existing required fields, changing error codes or auth semantics | Major (`/api/v2`) |

### 11.3 Deprecation, Sunset & Minimum Client Headers
- **Response Headers on Deprecated Endpoints:**
  - `Deprecation: true`
  - `Sunset: <RFC 7231 HTTP-date>` (minimum **90 days** notice before removal)
  - `Link: <https://api.bechakena.com/docs/v2>; rel="successor-version"`
- **Mobile Client Version Enforcement:** Clients send `X-App-Version: 1.2.0`. If below the configured `min_supported_app_version` in `app_config`, the API returns `426 Upgrade Required` (`CLIENT_UPGRADE_REQUIRED`) with `{ "min_version": "1.2.0", "store_url": "..." }`.
- **Retired Endpoints:** After the `Sunset` date passes, retired `v1` routes return `410 Gone` (`API_VERSION_SUNSET`).

---

## 12. Error Handling Catalog & Retry Policy

### 12.1 Error Envelope & Localization
- Every non-`2xx` response returns the standard JSON envelope (Section 0.3) with `error.code` (machine-readable uppercase snake_case), `error.message` (localized to `Accept-Language: en | bn`), `error.request_id`, `error.timestamp_utc`, and optional `error.details` (e.g., field-level Zod errors).
- **Anti-Enumeration Rule:** Auth, KYC, and NID dispute errors (`409 NID_UNAVAILABLE`, `KYC` submission responses) must **never** reveal whether an NID or phone number belongs to another user.
- **Production Safety:** Never leak stack traces, MongoDB collection names, KMS key IDs, or internal IPs in `error.message` or `error.details`.

### 12.2 Validation Error Format (`400 VALIDATION_ERROR`)
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input fields.",
    "request_id": "req_3c4a12",
    "timestamp_utc": "2026-12-05T12:10:00Z",
    "details": {
      "fields": [
        { "path": "price_bdt", "message": "Price must be between 100 and 5,000,000 BDT." },
        { "path": "specs.imei", "message": "Enter a valid 15-digit IMEI." }
      ]
    }
  }
}
```

### 12.3 Complete Domain Error Code Catalog

| HTTP | Error `code` | Trigger / Meaning | Client Action |
| :---: | :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Zod schema or `$jsonSchema` validation failed | Highlight `details.fields` inline |
| `400` | `INVALID_PHONE` | Not `+8801[3-9]\d{8}` | Prompt valid BD number |
| `400` | `INVALID_OTP` | Wrong 6-digit OTP (locks 15m on 5th try) | Show remaining attempts |
| `400` | `TERMS_REQUIRED` | `terms_accepted != true` on new sign-up | Require checkbox |
| `400` | `INVALID_NID_FORMAT` | Not 10/13/17 digits or invalid 17-digit year prefix | Fix NID field |
| `400` | `UNDERAGE_USER` | DOB `< 18` in `Asia/Dhaka` | Block KYC; show 18+ notice |
| `400` | `CHALLENGE_EXPIRED_OR_MISMATCH` | Spoken/submitted 4-digit code invalid or expired (`>5m`) | Request new code (`POST /kyc/consent`) |
| `400` | `INVALID_MEDIA_TYPE_OR_DURATION` | Bad MIME magic bytes, `<600x600px`, or video `!= 3-5s` | Re-capture media |
| `400` | `IMMUTABLE_FIELDS_LOCKED_AFTER_CHAT` | Tried to edit `category`, `specs`, or `condition` when `has_chats == true` | Disable locked fields in UI |
| `400` | `INVALID_IMEI_LUHN` | Smartphone IMEI failed 15-digit Luhn check | Prompt valid IMEI |
| `401` | `UNAUTHENTICATED` / `TOKEN_EXPIRED` | Missing or expired `access_token` | Call `POST /auth/refresh` |
| `401` | `TOKEN_REVOKED` | Refresh token reused, logged out, or user suspended/banned | Clear session & redirect to Login |
| `401` | `INVALID_WEBHOOK_SIGNATURE` | Payment gateway HMAC/IPN signature failed | Reject & log security alert |
| `403` | `SCOPE_RESTRICTED` | `STEPUP_PENDING`, `SUSPENDED_READONLY`, or `APPEAL_ONLY` calling restricted route | Route to Step-Up, Appeal, or Status screen |
| `403` | `USER_BLOCKED` / `THREAD_LOCKED` | Directed block or moderation lock active | Disable chat input & show banner |
| `403` | `REPORTING_RESTRICTED` | User has 3 bad-faith reports in 90 days | Show restriction notice |
| `403` | `SEGREGATION_OF_DUTIES` | Admin tried to review own appeal/case or approve own ban proposal | Return item to queue |
| `404` | `NOT_FOUND` / `LISTING_NOT_FOUND` | Resource missing or hidden (`REMOVED_BY_ADMIN` / `DRAFT` non-owner) | Show unavailable state |
| `409` | `SLOT_LIMIT` | Seller already has `5` `slot_held` listings | Prompt Mark Sold or Delete |
| `409` | `LISTING_CLOSED` | Listing became `SOLD`/`EXPIRED`/`DELETED`/`REMOVED` mid-chat | Lock chat to read-only (`N-09`) |
| `409` | `CLAIM_EXPIRED_OR_RESOLVED` | Admin submitted after 15m lock expired & another admin resolved | Refresh queue |
| `409` | `DUPLICATE_REPORT_24H` | Same user reported same target within 24h | Show `"Already under review"` |
| `409` | `UNDO_WINDOW_EXPIRED` | `Undo Sold` attempted `>24h` after `sold_at` | Disable Undo button |
| `409` | `DELETION_BLOCKED_OPEN_CASE` / `DELETION_BLOCKED_UNPAID_INVOICE` | Open case/appeal/proposal or `PENDING`/`OVERDUE` invoice | Show blocker reason |
| `409` | `NID_UNAVAILABLE` | Admin approval hit active duplicate `nid_hash` | Reject with generic user message |
| `410` | `OTP_EXPIRED` / `APPEAL_WINDOW_EXPIRED` / `API_VERSION_SUNSET` | Expired OTP (`>3m`), appeal window (`>90d` / `>7d` fee), or retired API | Prompt resend / show expired |
| `413` | `FILE_TOO_LARGE` | Photo `>5MB` or KYC video `>15MB` | Compress or re-record |
| `422` | `FEE_OVERDUE` | Seller has `OVERDUE` flat-fee invoice (`>7d`) | Redirect to `/billing/invoices` |
| `426` | `CLIENT_UPGRADE_REQUIRED` | `X-App-Version` below `min_supported_app_version` | Force app store update |
| `429` | `OTP_RATE_LIMITED` / `CHAT_RATE_LIMITED` / `KYC_LOCKED_30D` | Exceeded OTP, chat (`>10/min`), or KYC rejection caps | Respect `Retry-After` header |
| `502` | `SMS_GATEWAY_FAILED` | Both primary & fallback BD SMS providers failed (OTP quota preserved) | Show Retry button |
| `503` | `REDIS_UNAVAILABLE` | Redis down on write/WS handshake (fail-closed per security policy) | Exponential backoff retry |
| `503` | `FEE_NOT_CONFIGURED` | `app_config.flat_fee_bdt` unset when calling `Mark as Sold` | Admin must set fee first |

### 12.4 Client Retry & Idempotency Rules
- **Idempotency Replay:** Sending the same `Idempotency-Key` within **5 minutes** returns the cached HTTP status and JSON body without re-executing the mutation (if the first request is still in flight, returns `409 IDEMPOTENCY_IN_PROGRESS`).
- **Retryable Statuses:** Clients may automatically retry **only** `502`, `503`, `504`, or network timeouts on `GET` requests and on `POST` requests that carry an `Idempotency-Key` (max 3 attempts with exponential backoff + jitter: `1s`, `2s`, `4s`).
- **Non-Retryable Statuses:** Never auto-retry `400`, `401` (except single `POST /auth/refresh`), `403`, `404`, `409`, `410`, `413`, `422`, or `426`. For `429`, wait at least the seconds specified in the `Retry-After` response header.
