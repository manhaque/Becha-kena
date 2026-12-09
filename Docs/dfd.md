# Data Flow Diagram (DFD) Specification: Becha-Kena

> **Source Architecture:** [Architecture.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Architecture.md) (Revision 6 — Layered Monolith: Next.js + Express.js + MongoDB Atlas + Redis/BullMQ + Cloudflare R2 + Google Cloud Storage/KMS + Manual KYC + Flat Fee per Sold Ad)  
> **Notation:** Yourdon-DeMarco / Gane-Sarson (`E#` = External Entity, `P#` = Process, `D#` = Data Store, `F#` = Data Flow)

---

## 1. Context Diagram (Level 0 DFD)

- **Central System Process:** `P0: Becha-Kena Verified Classifieds System`
- **External Entities (`E1`–`E9`):**
  - **`E1` Buyer / Visitor:** Browses/searches listings, authenticates via OTP, submits manual KYC/step-up/disputes, chats with verified sellers, reports/blocks users, submits appeals, and manages account settings.
  - **`E2` Seller:** Authenticates and completes manual KYC/step-up/disputes, publishes/edits/renews/marks-sold ads, chats with verified buyers, reports/blocks users, settles flat seller-fee invoices, submits appeals, and manages settings.
  - **`E3` Support Admin:** Logs in with 2FA, manually reviews KYC submissions (`D.2`), moderates flagged listings (`D.3`), resolves grouped reports (`D.4`), issues temporary suspensions (`D.5`), and reviews L1 appeals (`D.6`).
  - **`E4` Super Admin:** Logs in with 2FA, performs four-eyes approvals for permanent NID bans/overturns (`D.5`/`D.6`), resolves NID disputes & recycled-SIM resets (`D.11`), fulfills law-enforcement disclosures (`D.10`), manages admin accounts (`D.9`), and audits logs (`D.8`).
  - **`E5` Bangladesh SMS Gateway (Primary + Fallback):** Delivers OTP codes and transactional/security SMS alerts and returns delivery callbacks.
  - **`E6` Firebase Cloud Messaging (FCM):** Delivers mobile/web push notifications.
  - **`E7` Payment Gateway (SSLCommerz / bKash Merchant):** Processes platform-only flat seller-fee invoice payments and sends signed IPN webhooks (never buyer-to-seller item escrow).
  - **`E8` Law Enforcement / Legal Authority:** Submits formal written identity-disclosure requests and receives encrypted, watermarked disclosure exports.
  - **`E9` Admin Alert Channel (Email / Slack / Paging):** Receives operational alerts for on-duty admins and Super Admins (HIGH reports, SLA warnings and breaches, admin lockouts, fraud alerts).
- **Context-Level Unidirectional Flows (`F01`–`F32`, `F37`, `F38`; internal flows `F33`–`F36` appear from Level 1 down; balanced 1:1 with Level 1):**
  - **`E1` → `P0`:** `F01` (Search & Filter), `F38` (Buyer Sale Confirmation), `F03` (OTP Login & Consent), `F05` (Settings/Unblock/Phone Change/Delete), `F06` (Manual KYC/Step-Up/Dispute), `F08` (Chat/Sync/Block), `F10` (Reports), `F11` (Appeals).
  - **`P0` → `E1`:** `F02` (Filtered Listings & Detail), `F04` (Auth Session & Scope), `F07` (KYC Challenge & Receipt), `F09` (Live Chat & Lock Banners), `F12` (In-App Notifications).
  - **`E2` → `P0`:** `F03` (OTP Login & Consent), `F05` (Settings/Unblock/Phone Change/Delete), `F06` (Manual KYC/Step-Up/Dispute), `F08` (Chat/Sync/Block), `F10` (Reports), `F11` (Appeals), `F13` (Listing Create/Edit/Renew/Delete), `F14` (Mark Sold / 24h Undo), `F15` (Flat-Fee Payment Initiation).
  - **`P0` → `E2`:** `F04` (Auth Session & Scope), `F07` (KYC Challenge & Receipt), `F09` (Live Chat & Lock Banners), `F12` (In-App Notifications), `F16` (Listing Status & Fee Invoices).
  - **`E3` → `P0`:** `F17` (Admin 2FA Login), `F20` (KYC Claim & Decision), `F22` (Listing/Report/Suspension/L1 Appeal Decisions).
  - **`P0` → `E3`:** `F18` (Admin Session & 2FA Challenge), `F21` (Watermarked 60s KYC Review Package), `F24` (Moderation Queues & Reported Chat), `F25` (Fraud Dashboard & Own Audit Logs).
  - **`E4` → `P0`:** `F17` (Admin 2FA Login), `F19` (Admin Lifecycle & 2FA Reset), `F20` (KYC Claim & Decision), `F23` (Four-Eyes Ban/Overturn, Disputes & Legal Decisions).
  - **`P0` → `E4`:** `F18` (Admin Session & 2FA Challenge), `F21` (Watermarked 60s KYC Review Package), `F24` (Escalated Queues, Reported Chat & Appeal Evidence), `F25` (Fraud Dashboard & Full Audit CSV).
  - **`P0` → `E5`:** `F26` (Outbound SMS Dispatch) | **`E5` → `P0`:** `F27` (SMS Delivery Callback).
  - **`P0` → `E6`:** `F28` (Outbound Push Payload).
  - **`P0` → `E7`:** `F29` (Flat-Fee Checkout Session) | **`E7` → `P0`:** `F30` (Signed Payment IPN Webhook).
  - **`E8` → `P0`:** `F31` (Formal Legal Request) | **`P0` → `E8`:** `F32` (Encrypted Watermarked Disclosure Export).
  - **`P0` → `E9`:** `F37` (Admin Alert: HIGH report, SLA warning/breach, admin lockout, fraud alert).

---

## 2. Level 1 DFD (Major Processes)

- **`P1` Authentication, Device Trust & Account Management:**
  - Processes user OTP auth & Terms consent (`F03`), account settings/unblock/phone-change/deletion (`F05`), admin 2FA login (`F17`), and Super Admin lifecycle commands (`F19`).
  - Reads/writes `D1` (`users`, `devices`, `consents`, `admin_users`), `D6` (`blocks` on unblock), and `D11` (Redis rate limits, JWT/admin sessions, idempotency); checks `D8` (blocks account deletion if unpaid invoice exists); returns `F04` / `F18`; appends admin auth/role events to `D9` (`F34`) and outbox events to `D10` (`F33`); writes durable `sessions` (hashed refresh tokens, revocation) in `D1`; sends OTP **synchronously** through `P6` (`F35`/`F36`) so the user sees the real send result; writes device-cluster and takeover signals to `D7` (`fraud_signals`).
- **`P2` Manual Identity Verification, Step-Up & Disputes:**
  - Processes user KYC, step-up, and NID-dispute submissions (`F06`) and admin KYC claims/decisions (`F20`).
  - Issues 5-min challenge codes (`F07`), reads/writes `D1` (duplicate/status updates), `D2` (`kyc_submissions`, `banned_nid_hashes`, Cloud KMS `MacSign`), and `D3` (GCP CMEK Private Bucket); serves watermarked 60s signed URLs (`F21`); writes `KYC_RECORD_VIEWED`/`KYC_APPROVED` to `D9` (`F34`) and `N-02`/`N-03`/`N-04` to `D10` (`F33`); writes banned-NID re-registration signals to `D7` (`fraud_signals`); retains the evidence pack (NID front + one still frame) in `D3` for disputes and ban appeals.
- **`P3` Listing Management, Search & Flat-Fee Billing:**
  - Serves Atlas Search queries (`F01` → `F02`) from `D4` + `D5` while checking Redis `listing_blocked` (`D11`).
  - Handles create/edit/renew/delete (`F13`), Mark Sold / 24h Undo (`F14`), and flat-fee checkout/webhooks (`F15`, `F29`, `F30`), returning statuses & invoices (`F16`).
  - Reads/writes `D1` (atomic 5-slot cap), `D4` (`listings`, `listing_revisions`, `listing_imei`, `photo_hashes`), `D5` (Cloudflare R2 EXIF-stripped WebP), `D6` (locks chats on sold/delete), `D8` (`seller_fee_invoices`, `seller_fee_credits`, `sale_confirmations`), `D2` (Cloud KMS `MacSign` for IMEI hashing), `D7` (`fraud_signals`: stolen-IMEI match, fee evasion), and `D10` (`F33`); also accepts buyer sale confirmations (`F38`) after a seller deletes or lets expire a listing with two-sided chats.
- **`P4` Verified Direct Chat & Lock Derivation:**
  - Processes Buyer and Seller chat messages, reconnect sync, and block requests (`F08`), returning live messages & derived lock banners (`F09`).
  - Validates Socket.IO auth & rate limits in `D11`, reads `D4` (`Listing.status == ACTIVE`), reads/writes `D6` (`chat_threads.lock_flags[]`, `messages`, `blocks`), writes async scam-keyword hits to `D7` (`fraud_signals`), and enqueues `N-08` push events to `D10` (`F33`).
- **`P5` Trust, Safety, Moderation & Legal Disclosure:**
  - Processes user reports (`F10`), appeals (`F11`), Support Admin decisions (`F22`), Super Admin four-eyes/dispute/legal decisions (`F23`), and formal law-enforcement requests (`F31`).
  - Reads/writes `D1`, `D2`, `D3` (appeal evidence & Super Admin fraud-appeal 60s signed URLs), `D4`, `D6` (reads single reported thread on **View Chat** + updates lock flags), `D7`, and `D9` (writes `F34` AND reads `D9` to export audit CSVs in `F25`); writes Redis revocation/blocked-listing keys to `D11` and outbox events to `D10` (`F33`); revokes `sessions` in `D1`; voids or confirms disputed fee invoices in `D8` (appeal type `FEE_INVOICE`); outputs `F24`, `F25`, `F32`.
- **`P6` Notification & Outbox Dispatch:**
  - Consumes `outbox_events` (`F33`) from `D10` via BullMQ (`D11`), enforces idempotent `event_id` deduplication, dispatches SMS (`F26` → `E5`, handles callback `F27`), dispatches Push (`F28` → `E6`, suppressed if chat thread active), writes 90-day In-App Inbox alerts (`F12`), and executes Redis session revocation + Socket.IO `disconnectSockets(true)` via `D11`; serves synchronous OTP sends for `P1` (`F35` request, `F36` result) with primary-to-fallback gateway failover; sends admin alerts to the Admin Alert Channel (`F37` → `E9`).
- **`P7` Scheduled Lifecycle & Retention Workers:**
  - Triggered by UTC BullMQ repeatable crons (`D11`); reads and updates `D1` (15m suspension auto-expiry), `D2`/`D3` (7d/30d/90d GCP KYC file purge), `D4`/`D6` (30d listing expiry & Day-27 warnings), `D7` (75%/100% SLA watchdog & 24h ban-proposal expiry), and `D8` (daily `fee-overdue-cron`); writes notification/revocation events to `D10` (`F33`); also runs slot reconciliation (`D1`/`D4`), payment-gateway reconciliation (`D8`), KYC typed-field and evidence-pack purge (`D2`/`D3`), chat-message hold sync (`D6`) and buyer sale-prompt expiry (`D8`).

---

## 3. Level 2 DFD (Core Process Decompositions)

### 3.1 Decomposition of `P2` (Manual Identity Verification, Step-Up & Disputes)
- **`P2.1` Consent & Challenge Issuance:** Receives start request (`F06`), writes versioned biometric consent to `D1`, generates single-use 4-digit code (`5m` TTL) in `D2`, returns challenge code (`F07`).
- **`P2.2` Media Validation & GCP Storage:** Validates photo (`<= 5MB`, EXIF stripped) and video (`<= 15MB`, `3–5s`) MIME/magic bytes; writes encrypted objects to `D3` (GCP CMEK Private Bucket).
- **`P2.3` Pre-Check & Silent HMAC Flagging:** Normalizes Bangla digits (`০-৯` → `0-9`), validates regex (`10|13|17`), `18 <= age <= 120` (`Asia/Dhaka`), and 17-digit year prefix; computes `nid_hash` via Cloud KMS `MacSign` (`D2`), reads `D1` & `D2`, writes silent flags (`DUPLICATE_NID`, `BANNED_NID`) to `D2`, sets `KYC_PENDING_MANUAL` in `D1`, emits `N-04` (`F33`).
- **`P2.4` Atomic Admin Claim & Watermarked Review:** Receives admin claim (`F20`), atomically locks oldest submission in `D2` (`15m`, recusal enforced), generates 60s GCP signed URLs from `D3`, logs `KYC_RECORD_VIEWED` to `D9` (`F34`), returns watermarked package (`F21`).
- **`P2.5` Decision, Re-Hash & QA Sampling:** Receives `KycDecision` (`F20`), enforces 7-item checklist; on Approve, recomputes `nid_hash` from admin-confirmed NID (`D2`), re-checks `D1`/`D2`, atomically updates `D1` (`VERIFIED`) + `D2` + `D9` (`F34`) + `D10` (`N-02`, `F33`), and samples `>= 5%` to QA queue; handles Reject (`N-03`), Recapture, and `SUSPECTED_FORGERY` escalation.

### 3.2 Decomposition of `P3` (Listing Management, Search & Flat-Fee Billing)
- **`P3.1` Search & Discovery:** Receives `F01` from `E1`, queries Atlas Search (`D4`), checks Redis `listing_blocked` (`D11`), resolves public R2 URLs (`D5`), re-reads MongoDB on Listing Detail, returns `F02` to `E1`.
- **`P3.2` Media Processing & Atomic Publish:** Receives `F13` from `E2`, verifies zero `OVERDUE` invoices in `D8`, atomically reserves 1 of 5 slots in `D1`, runs `sharp` EXIF strip + WebP resize to `D5`, creates `PENDING_CHECK` listing in `D4`.
- **`P3.3` Automated Integrity Checks:** Reads `PENDING_CHECK` listing (`D4`), runs 15s-SLA checks (prohibited keywords, cross-seller pHash, smartphone Luhn/hashed IMEI vs. `listing_imei` & `stolen_imei_reports` in `D4`), sets `ACTIVE` / `REJECTED` / `FLAGGED_REVIEW` (`D4`), returns status (`F16`) + outbox (`F33`).
- **`P3.4` Edit, Mark Sold & 24h Undo:** Receives `F13`/`F14` from `E2`; enforces post-chat field locks & writes `listing_revisions` (`D4`) + `N-20`; on *Mark as Sold*, atomically updates `D4` (`SOLD`), `D6` (`lock_flags[]`), `D1` (releases slot), and `D8` (applies `AVAILABLE` credit or inserts `PENDING` 7-day invoice) + `N-09`/`N-24` (`F33`); on *24h Undo*, voids `PENDING` invoice or issues 1-ad credit in `D8`.
- **`P3.5` Fee Checkout & Payment Webhook:** Receives `F15` from `E2`, reads `D8`, creates checkout session (`F29` → `E7`); receives signed IPN webhook (`F30` ← `E7`), verifies HMAC + `gateway_tx_id` idempotency, marks invoice `PAID` in `D8`, returns updated invoice view (`F16`).
- **`P3.6` Buyer-Confirmed Sale:** When a seller deletes, or the system expires, a listing with two-sided chats, creates `sale_confirmations` prompts in `D8` and `N-25` outbox events (`F33`); receives the buyer's answer (`F38`); the first `Yes` atomically sets `sale_source = BUYER_CONFIRMED` in `D4`, creates the flat-fee invoice in `D8`, and sends `N-26`; seller disputes arrive as `FEE_INVOICE` appeals (`F11` → `P5.4`).

### 3.3 Decomposition of `P5` (Moderation, Four-Eyes Enforcement & Legal Disclosure)
- **`P5.1` Report Ingestion & Per-User Grouping:** Receives `F10` from `E1`/`E2`, checks 24h deduplication, writes `reports` and upserts single open `moderation_cases` per `subject_user_id` in `D7` (recalculating `priority_rank` & `sla_deadline_at`).
- **`P5.2` Investigation, Chat Audit & Strikes:** Atomic claim by `E3`/`E4` (`F22`), reads `D7`/`D4`/`D1`; explicit **View Chat** reads reported thread from `D6`, writes `CHAT_VIEWED` to `D9` (`F34`), returns `F24`; applies D.4a strike ladder (`D7`), listing removal (`D4`, `D6`, `D11`), or temporary suspension (`D1`, `D4`, `D6`, `D10`).
- **`P5.3` Four-Eyes Ban & Overturn Execution:** Receives `F23` from `E4`; creates/approves `enforcement_proposals` (`D7`, `24h` TTL, `proposer != approver`); executes ACID transaction across `D1`, `D2`, `D4`, `D6`, `D9` (`F34`), `D10` (`F33`) + Redis revocation (`D11`).
- **`P5.4` Appeals & Identity Disputes:** Receives `F11` (`E1`/`E2`) and `F22`/`F23` (`E3`/`E4`); validates 90-day window & `reviewer != issuer`; reads evidence via 60s signed URLs (`D3`), resolves appeals (`D7`) & NID/Recycled-SIM disputes (`D2`, `D1`), returns `F24`/`F25` + `F33`/`F34`.
- **`P5.5` Law-Enforcement Disclosure & Audit Export:** Receives `F31` (`E8`) & `F23` (`E4`); logs `legal_requests` (`D7`), requires dual Super Admin + legal approval, reads approved fields from `D1`/`D2`/`D4`/`D6`, writes `LEGAL_DISCLOSURE` (`D9`), returns watermarked export (`F32`); also reads `D9` & `D7` (`fraud_signals`) to serve `F25`.

---

## 4. Data Dictionary

- `OtpAuthRequest` = `phone_number` (`+8801[3-9]\d{8}`) + `device_fingerprint` + `idempotency_key` + (`terms_consent_version`)
- `AuthSessionToken` = `access_jwt` (`user_id` + `role` + `status` + `scope:[FULL|STEPUP_PENDING|SUSPENDED_READONLY|APPEAL_ONLY]`) + `refresh_cookie` (`HttpOnly`)
- `AdminAuthRequest` = `work_email` + `password` + `totp_6_digit` + `client_ip`
- `AdminSession` = `admin_sid_cookie` (`HttpOnly; SameSite=Strict; 30m sliding`) + `csrf_token` + `admin_role:[SUPPORT_ADMIN|SUPER_ADMIN]`
- `KycSubmissionPayload` = `submission_type:[NEW|RESUBMIT|STEP_UP|MIGRATION|DISPUTE]` + `full_name` + `nid_number` (`10|13|17` digits) + `dob` + `nid_front_img` + `nid_back_img` + `challenge_video` (`3-5s`) + `challenge_code` (`4` digits) + `kyc_consent_v`
- `KycReviewPackage` = `submission_id` + `signed_urls[60s]` + `typed_fields` + `challenge_code` + `{silent_flags:[DUPLICATE_NID|BANNED_NID|STEP_UP_HASH_MISMATCH]}` + `watermark_meta`
- `KycDecision` = `submission_id` + `action:[APPROVE|REJECT|RECAPTURE|SUSPECTED_FORGERY]` + `checklist_flags[7]` + (`admin_confirmed_fields`) + (`reason_code`)
- `ListingPayload` = `category:[SMARTPHONES|LAPTOPS|ELECTRONICS]` + `title` + `description` + `price_bdt` (`100..5000000`) + `condition` + `city` + `area` + `specs` + (`imei_15_luhn`) + `2{photo_file}6`
- `ListingEditPayload` = `listing_id` + (`price_bdt`) + (`description`) + (`photos[]`) *(category/brand/model/IMEI/condition locked after first chat)*
- `ChatMessage` = `thread_id` + `sender_id` + `body` (`1..1000` plain-text chars) + `created_at_utc`
- `ChatLockState` = `{lock_flags:[BLOCKED_BY_BUYER|BLOCKED_BY_SELLER|LISTING_CLOSED:<reason>|PARTY_RESTRICTED]}` → derived `display_status`
- `BlockRequest` = `blocker_id` + `blocked_id` + `action:[BLOCK|UNBLOCK]`
- `ReportPayload` = `target_type:[LISTING|USER|CHAT]` + `target_id` + `subject_user_id` + `reason_code` + (`note[<=500]`) + `idempotency_key`
- `AppealPayload` = `enforcement_type:[SUSPENSION|PERMANENT_BAN|LISTING_REMOVAL|FEE_INVOICE]` + `enforcement_id` + `statement[<=1000]` + `0{evidence_file[JPEG|PNG|PDF,<=5MB]}3`
- `SellerFeeInvoice` = `invoice_id` + `seller_id` + `listing_id` + `amount_bdt` + `status:[PENDING|PAID|VOIDED|OVERDUE]` + `due_at_utc` + (`gateway_tx_id`)
- `PaymentWebhook` = `provider` + `invoice_id` + `gateway_tx_id` + `amount_bdt` + `payment_status` + `hmac_signature`
- `EnforcementProposal` = `proposal_id` + `type:[PERMANENT_BAN|BAN_OVERTURN]` + `proposer_id` + (`approver_id`) + `justification` + `expires_at_utc`
- `LegalDisclosureExport` = `legal_request_id` + `authority_ref` + `approved_fields` + `watermark` + `expiry_utc` + `encrypted_archive`
- `SmsPayload` = `phone_number` + `template_id` + `locale:[en|bn]` + `message_body` + `event_id`
- `PushPayload` = `fcm_token` + `notification_id` + `title` + `body` + `deep_link` + `event_id`
- `SyncOtpRequest` = `phone_number` + `otp_hash_ref` + `template_id` + `locale:[en|bn]` + `idempotency_key`
- `OtpSendResult` = `status:[SENT|FAILED]` + `gateway:[PRIMARY|FALLBACK]` + `quota_consumed:boolean`
- `AdminAlertPayload` = `alert_type:[HIGH_REPORT|SLA_WARNING|SLA_BREACH|ADMIN_LOCKOUT|FRAUD_ALERT]` + `subject_ref` + `severity` + `deep_link` + `event_id`
- `SaleConfirmation` = `listing_id` + `buyer_id` + `answer:[YES|NO]` + `prompted_at_utc` + `answered_at_utc`
- `OutboxEvent` = `event_id` + `event_type` + `payload` + `status:[PENDING|PROCESSED|FAILED]` + `created_at_utc`
- `AuditLogEntry` = `log_id` + `timestamp_utc` + `admin_id` + `admin_role` + `action_type` + `target_type` + `target_id` + `reason_code` + `ip_address`

---

## 5. Data Flow Table

| ID | Data Flow Name | Source | Destination | Key Payload | Level |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `F01` | Search & Filter Query | `E1` | `P3` (`P3.1`) | Keyword, category, city/area, price, condition | L0/L1/L2 |
| `F02` | Filtered Listings & Listing Detail | `P3` (`P3.1`) | `E1` | `ACTIVE` listings, Verified Badge, R2 URLs | L0/L1/L2 |
| `F03` | User OTP Login & Terms Consent | `E1`/`E2` | `P1` | `OtpAuthRequest`, 6-digit OTP | L0/L1 |
| `F04` | User Auth Session & Scope | `P1` | `E1`/`E2` | `AuthSessionToken`, step-up/ban/suspension state | L0/L1 |
| `F05` | Account Settings, Unblock, Phone Change & Delete | `E1`/`E2` | `P1` | Profile edits, `BlockRequest` (unblock), new phone OTP, delete confirm | L0/L1 |
| `F06` | Manual KYC, Step-Up & Dispute Submission | `E1`/`E2` | `P2` (`P2.1`–`P2.3`) | `KycSubmissionPayload`, dispute evidence | L0/L1/L2 |
| `F07` | Challenge Code & Submission Receipt | `P2` (`P2.1`, `P2.3`) | `E1`/`E2` | 4-digit challenge code (`5m` TTL), pending review status | L0/L1/L2 |
| `F08` | User Chat Message, Reconnect Sync & Block | `E1`/`E2` | `P4` | `ChatMessage`, `since_msg_id`, `BlockRequest` (block) | L0/L1 |
| `F09` | Live Chat Messages & Derived Lock Banners | `P4` | `E1`/`E2` | `ChatMessage`, `ChatLockState`, `listing_snapshot` | L0/L1 |
| `F10` | Listing / User / Chat Report Submission | `E1`/`E2` | `P5` (`P5.1`) | `ReportPayload` | L0/L1/L2 |
| `F11` | User Appeal or Fee-Invoice Dispute Submission | `E1`/`E2` | `P5` (`P5.4`) | `AppealPayload` (90-day window; 7-day window for `FEE_INVOICE`) | L0/L1/L2 |
| `F12` | In-App Notifications & Inbox | `P6` | `E1`/`E2` | `N-02`–`N-24` alerts, unread counts | L0/L1 |
| `F13` | Listing Create, Edit, Renew & Delete | `E2` | `P3` (`P3.2`, `P3.4`) | `ListingPayload`, `ListingEditPayload`, renew/delete actions | L0/L1/L2 |
| `F14` | Mark Sold & 24h Undo Sold | `E2` | `P3` (`P3.4`) | `listing_id`, optional `sold_to_user_id`, undo flag | L0/L1/L2 |
| `F15` | Seller Flat-Fee Payment Initiation | `E2` | `P3` (`P3.5`) | `invoice_id` checkout trigger | L0/L1/L2 |
| `F16` | Listing Status & Seller Fee Invoice View | `P3` (`P3.3`–`P3.5`) | `E2` | `ACTIVE`/`REJECTED`/`FLAGGED`/`SOLD`, `SellerFeeInvoice` | L0/L1/L2 |
| `F17` | Admin 2FA Login Request | `E3`/`E4` | `P1` | `AdminAuthRequest` | L0/L1 |
| `F18` | Admin Session Cookie & 2FA Challenge | `P1` | `E3`/`E4` | `AdminSession` (`30m` sliding, CSRF, role scope) | L0/L1 |
| `F19` | Admin Lifecycle & 2FA Reset Commands | `E4` | `P1` | Invite/deactivate admin, break-glass 2FA reset | L0/L1 |
| `F20` | KYC Claim & Manual Review Decision | `E3`/`E4` | `P2` (`P2.4`–`P2.5`) | Atomic claim request, `KycDecision` + 7-item checklist | L0/L1/L2 |
| `F21` | Watermarked KYC Review Package | `P2` (`P2.4`) | `E3`/`E4` | `KycReviewPackage` (60s signed URLs) | L0/L1/L2 |
| `F22` | Support Admin Moderation & L1 Appeal Decisions | `E3` | `P5` (`P5.2`, `P5.4`) | Approve/Remove ad, Strike, Suspend, Ban Recommend, L1 Appeal | L0/L1/L2 |
| `F23` | Super Admin Four-Eyes, Dispute & Legal Decisions | `E4` | `P5` (`P5.3`–`P5.5`) | `EnforcementProposal` approval, NID dispute/SIM reset, legal sign-off | L0/L1/L2 |
| `F24` | Moderation Queues, Reported Chat & Appeal Evidence | `P5` (`P5.2`, `P5.4`) | `E3`/`E4` | Grouped cases, flagged ads, single reported chat, 60s evidence URLs | L0/L1/L2 |
| `F25` | Fraud Dashboard Metrics & Audit Log CSV | `P5` (`P5.5`) | `E3`/`E4` | `fraud_signals`, SLA metrics, `AuditLogEntry` CSV | L0/L1/L2 |
| `F26` | Outbound SMS Dispatch | `P6` | `E5` | `SmsPayload` (`N-02`, `N-11`, `N-12`, `N-24` via outbox; `N-01` OTP uses the synchronous path `F35`/`F36`) | L0/L1 |
| `F27` | SMS Delivery Status Callback | `E5` | `P6` | Sent/failed status (triggers fallback gateway) | L0/L1 |
| `F28` | Outbound Push Notification | `P6` | `E6` | `PushPayload` (`N-02`–`N-24`) | L0/L1 |
| `F29` | Flat-Fee Checkout Session Request | `P3` (`P3.5`) | `E7` | `invoice_id`, `amount_bdt`, callback URLs | L0/L1/L2 |
| `F30` | Signed Payment IPN Webhook | `E7` | `P3` (`P3.5`) | `PaymentWebhook` (verified HMAC + `gateway_tx_id`) | L0/L1/L2 |
| `F31` | Formal Identity Disclosure Request | `E8` | `P5` (`P5.5`) | Written order, case reference, target scope | L0/L1/L2 |
| `F32` | Encrypted Watermarked Disclosure Export | `P5` (`P5.5`) | `E8` | `LegalDisclosureExport` + receipt | L0/L1/L2 |
| `F33` | Transactional Outbox Events | `P1`–`P5`, `P7` | `D10` → `P6` | `OutboxEvent` (notifications, revocations, socket kills) | L1/L2 |
| `F34` | Append-Only Audit Log Events | `P1`, `P2`, `P5` | `D9` | `AuditLogEntry` (`KYC_RECORD_VIEWED`, `CHAT_VIEWED`, `LEGAL_DISCLOSURE`, etc.) | L1/L2 |
| `F35` | Synchronous OTP Send Request | `P1` | `P6` | `SyncOtpRequest` | L1 |
| `F36` | OTP Send Result | `P6` | `P1` | `OtpSendResult` (success/failure, gateway used, quota consumed) | L1 |
| `F37` | Admin Alert Dispatch | `P6` | `E9` | `AdminAlertPayload` (`N-14`, `N-19`) | L0/L1 |
| `F38` | Buyer Sale Confirmation | `E1` | `P3` (`P3.6`) | `SaleConfirmation` (`N-25` answer) | L0/L1/L2 |

---

## 6. Process Table

### 6.1 Level 0 & Level 1 Processes
| Process ID | Process Name | Inputs | Outputs | Core Transformation / Business Logic |
| :--- | :--- | :--- | :--- | :--- |
| `P0` | Becha-Kena System | All external inputs (`E1`–`E8`) | All external outputs (`E1`–`E8`) | Verified-only P2P electronics classifieds platform. |
| `P1` | Auth, Device Trust & Account Mgmt | `F03`, `F05`, `F17`, `F19`, `F36`, `D1`, `D6`, `D8`, `D11` | `F04`, `F18`, `F33`, `F34`, `F35`, writes `D1` (incl. `sessions`), `D6`, `D7`, `D11` | OTP rate limits, JWT/Redis session scoping (`FULL`/`STEPUP_PENDING`/`SUSPENDED_READONLY`/`APPEAL_ONLY`), 30d idle step-up, admin 2FA/lifecycle, unblock, phone re-binding, deletion guard. |
| `P2` | Manual KYC, Step-Up & Disputes | `F06`, `F20`, `D1`, `D2`, `D3` | `F07`, `F21`, `F33`, `F34`, writes `D1`, `D2`, `D3`, `D7` | 5m challenge code, GCP CMEK upload, KMS `MacSign` silent duplicate/banned flagging, atomic 15m claim, 7-item checklist, 5% QA sampling. |
| `P3` | Listing Mgmt, Search & Flat-Fee Billing | `F01`, `F13`–`F15`, `F30`, `F38`, `D1`, `D2`, `D4`, `D5`, `D8`, `D11` | `F02`, `F16`, `F29`, `F33`, writes `D1`, `D4`, `D5`, `D6`, `D7`, `D8` | Atlas Search + Redis lag mask, atomic 5-slot cap, `sharp` EXIF strip → R2, 15s pHash/IMEI/keyword checks, edit locks + revisions, Mark Sold flat-fee invoice & 24h Undo credit. |
| `P4` | Verified Direct Chat & Lock Derivation | `F08`, `D4`, `D6`, `D11` | `F09`, `F33`, writes `D6`, `D7`, `D11` | Socket.IO auth & IDOR room check, `deriveChatState(lock_flags[])`, `<=10/min` spam limit, reconnect sync, directed blocks, async keyword scan → `fraud_signals`. |
| `P5` | Moderation, Four-Eyes & Legal Disclosure | `F10`, `F11`, `F22`, `F23`, `F31`, `D1`–`D9` | `F24`, `F25`, `F32`, `F33`, `F34`, writes `D1`, `D2`, `D4`, `D6`, `D7`, `D8`, `D9`, `D11` | Per-user case grouping, strike ladder, four-eyes proposals (24h TTL, proposer != approver), segregation-of-duties appeals, `CHAT_VIEWED`/`LEGAL_DISCLOSURE` audit, audit CSV export. |
| `P6` | Notification & Outbox Dispatch | `F27`, `F33`, `F35`, `D10`, `D11` | `F12`, `F26`, `F28`, `F36`, `F37`, writes `D10`, `D11` | BullMQ Outbox consumer (idempotent `event_id`), primary+fallback SMS failover, FCM push with active-thread suppression, instant Redis/Socket.IO kill. |
| `P7` | Scheduled Lifecycle & Retention Workers | UTC Crons (`D11`), reads `D1`–`D8` | `F33`, writes `D1`, `D2`, `D3`, `D4`, `D6`, `D7`, `D8` | 30d listing expiry, 15m suspension auto-expiry, 75%/100% SLA watchdog, 24h ban-proposal expiry, daily `fee-overdue-cron`, 7d/30d/90d GCP KYC purge. |

### 6.2 Level 2 Sub-Processes (`P2`, `P3`, `P5`)
| Process ID | Parent | Inputs | Outputs | Transformation |
| :--- | :---: | :--- | :--- | :--- |
| `P2.1` | `P2` | `F06` (consent/start) | `F07`, writes `D1`, `D2` | Stores versioned consent; issues 5m 4-digit challenge code. |
| `P2.2` | `P2` | `F06` (photos/video), `D2` | Writes `D3` | Validates magic bytes/size/duration, strips photo EXIF, uploads to GCP CMEK bucket. |
| `P2.3` | `P2` | `F06` (typed fields), `D1`, `D2` | `F07`, `F33`, writes `D1`, `D2`, `D7` | Normalizes Bangla digits, validates 18+ & format, KMS `MacSign` silent duplicate/banned flags, queues `KYC_PENDING_MANUAL`. |
| `P2.4` | `P2` | `F20` (claim), `D2`, `D3` | `F21`, `F34`, writes `D2` | Atomic 15m claim (recusal enforced), generates 60s signed URLs, logs `KYC_RECORD_VIEWED`. |
| `P2.5` | `P2` | `F20` (decision), `D1`, `D2` | `F33`, `F34`, writes `D1`, `D2` | Enforces 7-item checklist, re-hashes confirmed NID, approves/rejects/recaptures/escalates, 5% QA sampling. |
| `P3.1` | `P3` | `F01`, `D4`, `D5`, `D11` | `F02` | Executes Atlas Search, applies Redis `listing_blocked` mask, serves R2 URLs & fresh DB detail. |
| `P3.2` | `P3` | `F13`, `D1`, `D8` | Writes `D1`, `D4`, `D5` | Checks zero `OVERDUE` fees, reserves 1 of 5 slots atomically, EXIF-strips/compresses photos to R2, saves `PENDING_CHECK`. |
| `P3.3` | `P3` | `D4` (`PENDING_CHECK`), `D2` (KMS IMEI hash) | `F16`, `F33`, writes `D4`, `D7` | 15s-SLA keyword, cross-seller pHash & smartphone IMEI checks; sets `ACTIVE`/`REJECTED`/`FLAGGED_REVIEW`. |
| `P3.4` | `P3` | `F13` (edit/renew/del), `F14`, `D1`, `D4`, `D8` | `F16`, `F33`, writes `D1`, `D4`, `D6`, `D8` | Locks post-chat fields + revisions; Mark Sold locks chats & issues flat-fee invoice/applies credit; 24h Undo voids/credits. |
| `P3.5` | `P3` | `F15`, `F30`, `D8` | `F16`, `F29`, writes `D8` | Initiates `E7` checkout; verifies signed IPN webhook (`gateway_tx_id` idempotent) & marks invoice `PAID`. |
| `P3.6` | `P3` | `F38`, `D4`, `D6`, `D8` | `F33`, writes `D4`, `D8` | Sends buyer prompts for deleted/expired two-sided-chat listings; first `Yes` creates the flat-fee invoice (`sale_source = BUYER_CONFIRMED`). |
| `P5.1` | `P5` | `F10`, `D7` | Writes `D7` | Validates 24h dedup; groups report into single open `moderation_cases` per `subject_user_id` with updated priority/SLA. |
| `P5.2` | `P5` | `F22`, `D1`, `D4`, `D6`, `D7` | `F24`, `F33`, `F34`, writes `D1`, `D4`, `D6`, `D7`, `D11` | Atomic claim; explicit View Chat (`CHAT_VIEWED`); removes listing, adds strikes (D.4a), or issues suspension. |
| `P5.3` | `P5` | `F23`, `D1`, `D2`, `D4`, `D6`, `D7` | `F33`, `F34`, writes `D1`, `D2`, `D4`, `D6`, `D7`, `D11` | Four-eyes `enforcement_proposals` (proposer != approver, 24h TTL); ACID permanent NID ban or overturn + Redis revocation. |
| `P5.4` | `P5` | `F11`, `F22`, `F23`, `D1`, `D2`, `D3`, `D7`, `D8` | `F24`, `F33`, `F34`, writes `D1`, `D2`, `D4`, `D6`, `D7`, `D8` | 90-day appeal window & segregation of duties; resolves listing/suspension/ban appeals and NID/recycled-SIM disputes. |
| `P5.5` | `P5` | `F23`, `F31`, `D1`, `D2`, `D4`, `D6`, `D7`, `D9` | `F25`, `F32`, `F34`, writes `D7` | Dual Super Admin + legal sign-off for encrypted watermarked `E8` disclosure (`LEGAL_DISCLOSURE`); serves Fraud Dashboard & Audit CSV. |

---

## 7. Data Store Table

| Store ID | Data Store Name | Physical Technology (`Architecture.md`) | Collections / Objects Held | Security & Retention Policy |
| :--- | :--- | :--- | :--- | :--- |
| `D1` | Users, Devices, Sessions & Config | MongoDB Atlas (Replica Set) | `users`, `devices`, `consents`, `sessions`, `admin_users`, `app_config` | Partial unique index on active `phone_number` & `nid_hash`; Argon2id + encrypted TOTP for admins. |
| `D2` | KYC & Identity Security | MongoDB Atlas + Google Cloud KMS | `kyc_submissions`, `kyc_attempts`, `banned_nid_hashes`, `nid_disputes` | KMS `MacSign` HMAC-SHA256 (key never leaves KMS); banned hashes permanent. |
| `D3` | Private KYC & Evidence Bucket | Google Cloud Storage (`becha-kyc` CMEK) | NID front/back, challenge videos, evidence pack (NID front + one still frame), appeal evidence | Uniform bucket access, no public URLs, 60s signed URLs; NID back and video purged 7d (rejected) / 30d (approved); evidence pack kept until account closure (or 90d after the ban appeal window); appeal evidence 90d. |
| `D4` | Listings & Integrity Store | MongoDB Atlas + Atlas Search | `listings`, `listing_revisions`, `listing_imei`, `stolen_imei_reports`, `photo_hashes`, `locations` | Atlas Search index on `ACTIVE` ads; hashed IMEIs + pHash bucketed index. |
| `D5` | Public Listing Media Bucket | Cloudflare R2 + CDN | EXIF-stripped WebP listing photos & thumbnails | Zero-egress public CDN; `temp/` prefix auto-purged after 24h. |
| `D6` | Chat & Blocks Store | MongoDB Atlas | `chat_threads` (`lock_flags[]`), `messages`, `blocks` | Directed `(blocker_id, blocked_id)` unique index; participant IDOR enforced; `messages` expire 12 months after the last message (TTL, held while a case is open). |
| `D7` | Moderation, Appeals & Legal | MongoDB Atlas | `moderation_cases`, `reports`, `strikes`, `enforcement_proposals`, `appeals`, `fraud_signals`, `legal_requests` | One open case per `subject_user_id`; 12m strike history keyed to `nid_hash`. |
| `D8` | Seller Billing Store | MongoDB Atlas | `seller_fee_invoices`, `seller_fee_credits`, `sale_confirmations` | Unique partial index on `listing_id` (`PENDING`/`PAID`); gateway webhook idempotency on `gateway_tx_id`. |
| `D9` | Immutable Audit Log Store | MongoDB Atlas | `audit_logs` | DB role grants `insert` & `find` only (append-only; no update/delete). |
| `D10` | Notifications & Outbox | MongoDB Atlas | `notifications`, `outbox_events` | `notifications` 90-day TTL index; processed outbox events purged after 7 days. |
| `D11` | Session, Rate-Limit & Queue | Managed Redis + BullMQ | Revoked JWTs, `user_status`, `listing_blocked`, OTP limits, `Idempotency-Key`, BullMQ queues | Cache only: authoritative ban and session state is durable in `D1` (`users`, `sessions`). Fail-closed (`503`) on writes/WebSockets if Redis is unavailable; a cold or flushed cache is rebuilt from MongoDB. |

---

## 8. Mermaid Diagrams

### 8.1 Context Diagram (Level 0)
```mermaid
flowchart LR
    E1["E1: Buyer / Visitor"]
    E2["E2: Seller"]
    E3["E3: Support Admin"]
    E4["E4: Super Admin"]
    E5["E5: BD SMS Gateway"]
    E6["E6: Firebase FCM"]
    E7["E7: Payment Gateway (SSLCommerz/bKash)"]
    E8["E8: Law Enforcement"]

    P0(("P0: Becha-Kena\nVerified Classifieds\nSystem"))

    E1 -->|"F01,F03,F05,F06,F08,F10,F11,F38"| P0
    P0 -->|"F02,F04,F07,F09,F12"| E1

    E2 -->|"F03,F05,F06,F08,F10,F11,F13-F15"| P0
    P0 -->|"F04,F07,F09,F12,F16"| E2

    E3 -->|"F17,F20,F22"| P0
    P0 -->|"F18,F21,F24,F25"| E3

    E4 -->|"F17,F19,F20,F23"| P0
    P0 -->|"F18,F21,F24,F25"| E4

    P0 -->|"F26: SMS Dispatch"| E5
    E5 -->|"F27: Delivery Callback"| P0

    P0 -->|"F28: Push Payload"| E6

    P0 -->|"F29: Fee Checkout"| E7
    E7 -->|"F30: Signed IPN Webhook"| P0

    E8 -->|"F31: Legal Request"| P0
    P0 -->|"F32: Watermarked Export"| E8
    P0 -->|"F37: Admin Alerts"| E9["E9: Admin Alert Channel (Email/Slack/Paging)"]
```

### 8.2 Level 1 DFD (Balanced with Level 0)
```mermaid
flowchart TD
    E1["E1: Buyer / Visitor"]
    E2["E2: Seller"]
    E3["E3: Support Admin"]
    E4["E4: Super Admin"]
    E5["E5: BD SMS Gateway"]
    E6["E6: Firebase FCM"]
    E7["E7: Payment Gateway"]
    E8["E8: Law Enforcement"]

    P1(["P1: Auth, Device Trust\n& Account Mgmt"])
    P2(["P2: Manual KYC,\nStep-Up & Disputes"])
    P3(["P3: Listings, Search\n& Flat-Fee Billing"])
    P4(["P4: Verified Direct Chat\n& Lock Derivation"])
    P5(["P5: Moderation, Four-Eyes\n& Legal Disclosure"])
    P6(["P6: Notification &\nOutbox Dispatch"])
    P7(["P7: Scheduled Lifecycle\n& Retention Workers"])
    E9["E9: Admin Alert Channel\n(Email/Slack/Paging)"]

    D1[("D1: Users/Devices/Consents")]
    D2[("D2: KYC & KMS HMAC")]
    D3[("D3: GCP Private KYC Bucket")]
    D4[("D4: Listings/IMEI/pHash")]
    D5[("D5: Cloudflare R2 Media")]
    D6[("D6: Chat & Blocks")]
    D7[("D7: Moderation/Appeals/Legal")]
    D8[("D8: Seller Fee Billing")]
    D9[("D9: Immutable Audit Logs")]
    D10[("D10: Notifications/Outbox")]
    D11[("D11: Redis/BullMQ")]

    E1 & E2 -->|"F03,F05"| P1
    P1 -->|"F04"| E1 & E2
    E3 & E4 -->|"F17"| P1
    E4 -->|"F19"| P1
    P1 -->|"F18"| E3 & E4
    P1 <--> D1
    P1 <--> D6
    D8 --> P1
    P1 <--> D11

    E1 & E2 -->|"F06"| P2
    P2 -->|"F07"| E1 & E2
    E3 & E4 -->|"F20"| P2
    P2 -->|"F21"| E3 & E4
    P2 <--> D1
    P2 <--> D2
    P2 <--> D3

    E1 -->|"F01"| P3
    P3 -->|"F02"| E1
    E2 -->|"F13,F14,F15"| P3
    P3 -->|"F16"| E2
    P3 <--> D1
    P3 <--> D4
    P3 <--> D5
    P3 --> D6
    P3 <--> D8
    P3 <--> D11
    P3 -->|"F29"| E7
    E7 -->|"F30"| P3

    E1 & E2 -->|"F08"| P4
    P4 -->|"F09"| E1 & E2
    D4 --> P4
    P4 <--> D6
    P4 --> D7
    P4 <--> D11

    E1 & E2 -->|"F10,F11"| P5
    E3 -->|"F22"| P5
    E4 -->|"F23"| P5
    P5 -->|"F24,F25"| E3 & E4
    E8 -->|"F31"| P5
    P5 -->|"F32"| E8
    P5 <--> D1 & D2 & D3 & D4 & D6 & D7
    P5 --> D11
    P1 & P2 -->|"F34"| D9
    P5 <-->|"F34 / CSV Read"| D9

    P1 & P2 & P3 & P4 & P5 & P7 -->|"F33"| D10
    D10 --> P6
    P6 <--> D11
    P6 -->|"F26"| E5
    E5 -->|"F27"| P6
    P6 -->|"F28"| E6
    P6 -->|"F12"| E1 & E2

    D11 -->|"UTC Crons"| P7
    P7 <--> D1 & D2 & D3 & D4 & D6 & D7 & D8

    P1 -->|"F35 OTP send"| P6
    P6 -->|"F36 result"| P1
    P6 -->|"F37 admin alerts"| E9
    E1 -->|"F38 sale confirm"| P3
    P1 & P2 & P3 --> D7
    P3 --> D2
    P5 <--> D8
```

### 8.3 Level 2 DFD — `P2` Manual KYC, `P3` Listings/Billing & `P5` Moderation/Legal

#### Level 2A: `P2` Manual Identity Verification, Step-Up & Disputes
```mermaid
flowchart LR
    U["E1/E2: User"]
    A["E3/E4: Admin"]
    D1[("D1: Users")]
    D2[("D2: KYC & KMS")]
    D3[("D3: GCP Bucket")]
    D9[("D9: Audit Logs")]
    D10[("D10: Outbox")]

    P21(["P2.1: Consent &\n5m Challenge"])
    P22(["P2.2: Media Check\n& GCP Upload"])
    P23(["P2.3: Pre-Check &\nKMS HMAC Flags"])
    P24(["P2.4: Atomic Claim\n& 60s Signed URLs"])
    P25(["P2.5: Checklist,\nRe-Hash & 5% QA"])

    U -->|"F06"| P21
    P21 -->|"F07"| U
    P21 --> D1 & D2
    U -->|"F06 (Media)"| P22 --> D3
    U -->|"F06 (Fields)"| P23
    P23 <--> D1 & D2
    P23 -->|"F07"| U
    P23 -->|"F33"| D10
    A -->|"F20 (Claim)"| P24
    P24 <--> D2
    D3 --> P24
    P24 -->|"F21"| A
    P24 -->|"F34"| D9
    A -->|"F20 (Decision)"| P25
    P25 <--> D1 & D2
    P25 -->|"F34"| D9
    P25 -->|"F33"| D10
```

#### Level 2B: `P3` Listing Management, Search & Flat-Fee Billing
```mermaid
flowchart LR
    E1["E1: Buyer"]
    E2["E2: Seller"]
    E7["E7: Payment Gateway"]
    D1[("D1: Users/Slots")]
    D4[("D4: Listings/IMEI")]
    D5[("D5: R2 Media")]
    D6[("D6: Chat Locks")]
    D8[("D8: Fee Billing")]
    D10[("D10: Outbox")]
    D11[("D11: Redis")]

    P31(["P3.1: Atlas Search\n& Redis Lag Mask"])
    P32(["P3.2: 5-Slot Cap &\nEXIF-Stripped R2"])
    P33(["P3.3: 15s Auto-Check\npHash/IMEI/Words"])
    P34(["P3.4: Edit, Mark Sold\n& 24h Undo/Credit"])
    P35(["P3.5: Checkout &\nSigned IPN Webhook"])

    E1 -->|"F01"| P31 -->|"F02"| E1
    D4 & D5 & D11 --> P31

    E2 -->|"F13 (Create)"| P32
    P32 <--> D1 & D8
    P32 --> D4 & D5

    D4 --> P33 --> D4
    P33 -->|"F16"| E2
    P33 -->|"F33"| D10

    E2 -->|"F13/F14"| P34
    P34 <--> D1 & D4 & D8
    P34 --> D6
    P34 -->|"F16"| E2
    P34 -->|"F33"| D10

    E2 -->|"F15"| P35
    P35 <--> D8
    P35 -->|"F29"| E7
    E7 -->|"F30"| P35
    P35 -->|"F16"| E2

    P36(["P3.6: Buyer Sale Confirm\n& Fee Invoice"])
    E1 -->|"F38"| P36
    P36 <--> D4
    P36 <--> D8
    P36 -->|"F33"| D10
```

#### Level 2C: `P5` Trust, Safety, Moderation & Legal Disclosure
```mermaid
flowchart LR
    U["E1/E2: User"]
    E3["E3: Support Admin"]
    E4["E4: Super Admin"]
    E8["E8: Law Enforcement"]
    D1[("D1: Users")]
    D2[("D2: KYC/Bans")]
    D3[("D3: GCP Evidence")]
    D4[("D4: Listings")]
    D6[("D6: Chats")]
    D7[("D7: Cases/Appeals")]
    D9[("D9: Audit Logs")]
    D10[("D10: Outbox")]
    D11[("D11: Redis")]

    P51(["P5.1: Report Dedup\n& Per-User Group"])
    P52(["P5.2: Investigation,\nChat Audit & Strikes"])
    P53(["P5.3: Four-Eyes Ban\n& Overturn ACID"])
    P54(["P5.4: 90d Appeals\n& NID Disputes"])
    P55(["P5.5: Legal Export\n& Audit/Fraud View"])

    U -->|"F10"| P51 --> D7
    E3 -->|"F22"| P52
    P52 <--> D1 & D4 & D6 & D7
    P52 --> D11 & D9 & D10
    P52 -->|"F24"| E3

    E4 -->|"F23"| P53
    P53 <--> D1 & D2 & D4 & D6 & D7
    P53 --> D11 & D9 & D10

    U -->|"F11"| P54
    E3 & E4 -->|"F22/F23"| P54
    D8[("D8: Fee Billing")]
    P54 <--> D1 & D2 & D3 & D7 & D8
    P54 --> D9 & D10
    P54 -->|"F24"| E3 & E4

    E8 -->|"F31"| P55 -->|"F32"| E8
    E4 -->|"F23"| P55
    D1 & D2 & D4 & D6 & D7 & D9 --> P55
    P55 -->|"F34"| D9
    P55 -->|"F25"| E3 & E4
```

---

## 9. Draw.io XML (Importable into app.diagrams.net)

- Copy the XML block below into a `.drawio` file (or **Extras → Edit Diagram** in [app.diagrams.net](https://app.diagrams.net)) to open both the **Context Diagram (Level 0 — Unidirectional Flows)** and the **Balanced Level 1 DFD (All Entities, Processes & Stores)**.

```xml
<mxfile host="app.diagrams.net" modified="2026-11-30T23:38:00.000Z" agent="Becha-Kena-DFD-v2" version="24.7.17">
  <diagram id="becha-kena-l0" name="Context Diagram (Level 0)">
    <mxGraphModel dx="1280" dy="840" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1280" pageHeight="840">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="P0" value="P0&#xa;Becha-Kena&#xa;Verified Classifieds&#xa;System" style="ellipse;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;fontStyle=1;fontSize=13;" vertex="1" parent="1">
          <mxGeometry x="510" y="310" width="220" height="150" as="geometry"/>
        </mxCell>
        <mxCell id="E1" value="E1: Buyer / Visitor" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="40" y="70" width="180" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="E2" value="E2: Seller" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="40" y="230" width="180" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="E3" value="E3: Support Admin" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#e1d5e7;strokeColor=#9673a6;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="40" y="420" width="180" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="E4" value="E4: Super Admin" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#e1d5e7;strokeColor=#9673a6;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="40" y="590" width="180" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="E5" value="E5: BD SMS Gateway&#xa;(Primary + Fallback)" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#f8cecc;strokeColor=#b85450;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="1020" y="70" width="200" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="E6" value="E6: Firebase FCM" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#f8cecc;strokeColor=#b85450;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="1020" y="230" width="200" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="E7" value="E7: Payment Gateway&#xa;(SSLCommerz / bKash)" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="1020" y="420" width="200" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="E8" value="E8: Law Enforcement /&#xa;Legal Authority" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#f5f5f5;strokeColor=#666666;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="1020" y="590" width="200" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="l0_1a" value="F01,F03,F05,F06,F08,F10,F11,F38" style="endArrow=classic;html=1;exitX=1;exitY=0.25;entryX=0.1;entryY=0.15;" edge="1" parent="1" source="E1" target="P0"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_1b" value="F02,F04,F07,F09,F12" style="endArrow=classic;html=1;exitX=0;exitY=0.25;entryX=1;entryY=0.75;" edge="1" parent="1" source="P0" target="E1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_2a" value="F03,F05,F06,F08,F10,F11,F13-F15" style="endArrow=classic;html=1;exitX=1;exitY=0.25;entryX=0;entryY=0.35;" edge="1" parent="1" source="E2" target="P0"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_2b" value="F04,F07,F09,F12,F16" style="endArrow=classic;html=1;exitX=0;exitY=0.45;entryX=1;entryY=0.75;" edge="1" parent="1" source="P0" target="E2"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_3a" value="F17,F20,F22" style="endArrow=classic;html=1;exitX=1;exitY=0.25;entryX=0;entryY=0.6;" edge="1" parent="1" source="E3" target="P0"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_3b" value="F18,F21,F24,F25" style="endArrow=classic;html=1;exitX=0;exitY=0.72;entryX=1;entryY=0.75;" edge="1" parent="1" source="P0" target="E3"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_4a" value="F17,F19,F20,F23" style="endArrow=classic;html=1;exitX=1;exitY=0.25;entryX=0.1;entryY=0.85;" edge="1" parent="1" source="E4" target="P0"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_4b" value="F18,F21,F24,F25" style="endArrow=classic;html=1;exitX=0.2;exitY=0.95;entryX=1;entryY=0.75;" edge="1" parent="1" source="P0" target="E4"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_5a" value="F26: SMS Dispatch" style="endArrow=classic;html=1;exitX=0.9;exitY=0.15;entryX=0;entryY=0.25;" edge="1" parent="1" source="P0" target="E5"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_5b" value="F27: Delivery Callback" style="endArrow=classic;html=1;exitX=0;exitY=0.75;entryX=1;entryY=0.25;" edge="1" parent="1" source="E5" target="P0"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_6" value="F28: Push Payload" style="endArrow=classic;html=1;exitX=1;exitY=0.4;entryX=0;entryY=0.5;" edge="1" parent="1" source="P0" target="E6"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_7a" value="F29: Fee Checkout" style="endArrow=classic;html=1;exitX=1;exitY=0.6;entryX=0;entryY=0.25;" edge="1" parent="1" source="P0" target="E7"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_7b" value="F30: Signed IPN Webhook" style="endArrow=classic;html=1;exitX=0;exitY=0.75;entryX=1;entryY=0.72;" edge="1" parent="1" source="E7" target="P0"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_8a" value="F31: Legal Request" style="endArrow=classic;html=1;exitX=0;exitY=0.25;entryX=0.9;entryY=0.85;" edge="1" parent="1" source="E8" target="P0"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="l0_8b" value="F32: Watermarked Export" style="endArrow=classic;html=1;exitX=0.8;exitY=0.95;entryX=0;entryY=0.75;" edge="1" parent="1" source="P0" target="E8"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="E9" value="E9: Admin Alert Channel&#xa;(Email / Slack / Paging)" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#f8cecc;strokeColor=#b85450;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="510" y="700" width="220" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="l0_9" value="F37: Admin Alerts" style="endArrow=classic;html=1;" edge="1" parent="1" source="P0" target="E9"><mxGeometry relative="1" as="geometry"/></mxCell>
      </root>
    </mxGraphModel>
  </diagram>
  <diagram id="becha-kena-l1" name="Level 1 DFD (Balanced)">
    <mxGraphModel dx="1600" dy="960" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1600" pageHeight="960">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="E1" value="E1: Buyer / Visitor" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="20" y="60" width="150" height="55" as="geometry"/>
        </mxCell>
        <mxCell id="E2" value="E2: Seller" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="20" y="210" width="150" height="55" as="geometry"/>
        </mxCell>
        <mxCell id="E3" value="E3: Support Admin" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#e1d5e7;strokeColor=#9673a6;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="20" y="380" width="150" height="55" as="geometry"/>
        </mxCell>
        <mxCell id="E4" value="E4: Super Admin" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#e1d5e7;strokeColor=#9673a6;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="20" y="540" width="150" height="55" as="geometry"/>
        </mxCell>
        <mxCell id="E8" value="E8: Law Enforcement" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#f5f5f5;strokeColor=#666666;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="20" y="700" width="150" height="55" as="geometry"/>
        </mxCell>
        <mxCell id="P1" value="P1: Auth, Device Trust&#xa;&amp; Account Mgmt" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="270" y="50" width="190" height="65" as="geometry"/>
        </mxCell>
        <mxCell id="P2" value="P2: Manual KYC,&#xa;Step-Up &amp; Disputes" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="270" y="180" width="190" height="65" as="geometry"/>
        </mxCell>
        <mxCell id="P3" value="P3: Listings, Search&#xa;&amp; Flat-Fee Billing" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="270" y="310" width="190" height="65" as="geometry"/>
        </mxCell>
        <mxCell id="P4" value="P4: Verified Direct Chat&#xa;&amp; Lock Derivation" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="270" y="440" width="190" height="65" as="geometry"/>
        </mxCell>
        <mxCell id="P5" value="P5: Moderation, Four-Eyes&#xa;&amp; Legal Disclosure" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="270" y="580" width="190" height="65" as="geometry"/>
        </mxCell>
        <mxCell id="D1" value="D1: Users / Devices / Consents" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#f5f5f5;strokeColor=#666666;" vertex="1" parent="1">
          <mxGeometry x="580" y="40" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D2" value="D2: KYC &amp; Cloud KMS HMAC" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#f5f5f5;strokeColor=#666666;" vertex="1" parent="1">
          <mxGeometry x="580" y="105" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D3" value="D3: GCP Private KYC Bucket" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#ffe6cc;strokeColor=#d79b00;" vertex="1" parent="1">
          <mxGeometry x="580" y="170" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D4" value="D4: Listings / IMEI / pHash" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#f5f5f5;strokeColor=#666666;" vertex="1" parent="1">
          <mxGeometry x="580" y="235" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D5" value="D5: Cloudflare R2 Media" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#ffe6cc;strokeColor=#d79b00;" vertex="1" parent="1">
          <mxGeometry x="580" y="300" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D6" value="D6: Chat &amp; Directed Blocks" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#f5f5f5;strokeColor=#666666;" vertex="1" parent="1">
          <mxGeometry x="580" y="365" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D7" value="D7: Moderation / Appeals / Legal" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#f5f5f5;strokeColor=#666666;" vertex="1" parent="1">
          <mxGeometry x="580" y="430" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D8" value="D8: Seller Fee Billing" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#f5f5f5;strokeColor=#666666;" vertex="1" parent="1">
          <mxGeometry x="580" y="495" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D9" value="D9: Immutable Audit Logs" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#f8cecc;strokeColor=#b85450;" vertex="1" parent="1">
          <mxGeometry x="580" y="560" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D10" value="D10: Notifications &amp; Outbox" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#d5e8d4;strokeColor=#82b366;" vertex="1" parent="1">
          <mxGeometry x="580" y="630" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="D11" value="D11: Redis / BullMQ" style="shape=partialRectangle;whiteSpace=wrap;html=1;left=0;right=0;fillColor=#e1d5e7;strokeColor=#9673a6;" vertex="1" parent="1">
          <mxGeometry x="580" y="700" width="210" height="38" as="geometry"/>
        </mxCell>
        <mxCell id="P6" value="P6: Notification &amp;&#xa;Outbox Dispatch" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="920" y="180" width="190" height="65" as="geometry"/>
        </mxCell>
        <mxCell id="P7" value="P7: Scheduled Lifecycle&#xa;&amp; Retention Workers" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="920" y="560" width="190" height="65" as="geometry"/>
        </mxCell>
        <mxCell id="E5" value="E5: BD SMS Gateway" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#f8cecc;strokeColor=#b85450;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="1240" y="110" width="180" height="55" as="geometry"/>
        </mxCell>
        <mxCell id="E6" value="E6: Firebase FCM" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#f8cecc;strokeColor=#b85450;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="1240" y="230" width="180" height="55" as="geometry"/>
        </mxCell>
        <mxCell id="E7" value="E7: Payment Gateway" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="1240" y="380" width="180" height="55" as="geometry"/>
        </mxCell>
        <mxCell id="f_e1_p1" value="F03,F05/F04" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E1" target="P1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e2_p1" value="F03,F05/F04" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E2" target="P1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e3_p1" value="F17/F18" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E3" target="P1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e4_p1" value="F17,F19/F18" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E4" target="P1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e1_p2" value="F06/F07" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E1" target="P2"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e2_p2" value="F06/F07" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E2" target="P2"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e3_p2" value="F20/F21" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E3" target="P2"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e4_p2" value="F20/F21" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E4" target="P2"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e1_p3" value="F01,F38/F02" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E1" target="P3"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e2_p3" value="F13-F15/F16" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E2" target="P3"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e1_p4" value="F08/F09" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E1" target="P4"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e2_p4" value="F08/F09" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E2" target="P4"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e1_p5" value="F10,F11" style="endArrow=classic;html=1;" edge="1" parent="1" source="E1" target="P5"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e2_p5" value="F10,F11" style="endArrow=classic;html=1;" edge="1" parent="1" source="E2" target="P5"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e3_p5" value="F22/F24,F25" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E3" target="P5"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e4_p5" value="F23/F24,F25" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E4" target="P5"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_e8_p5" value="F31/F32" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="E8" target="P5"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_p3_e7" value="F29/F30" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P3" target="E7"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_p6_e5" value="F26/F27" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P6" target="E5"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_p6_e6" value="F28" style="endArrow=classic;html=1;" edge="1" parent="1" source="P6" target="E6"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_p6_e1" value="F12" style="endArrow=classic;html=1;" edge="1" parent="1" source="P6" target="E1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_p6_e2" value="F12" style="endArrow=classic;html=1;" edge="1" parent="1" source="P6" target="E2"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p1_d1" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P1" target="D1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p1_d11" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P1" target="D11"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p1_d9" style="endArrow=classic;html=1;" edge="1" parent="1" source="P1" target="D9"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p2_d1" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P2" target="D1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p2_d2" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P2" target="D2"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p2_d3" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P2" target="D3"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p2_d9" style="endArrow=classic;html=1;" edge="1" parent="1" source="P2" target="D9"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p3_d1" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P3" target="D1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p3_d4" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P3" target="D4"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p3_d5" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P3" target="D5"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p3_d6" style="endArrow=classic;html=1;" edge="1" parent="1" source="P3" target="D6"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p3_d8" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P3" target="D8"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p4_d4" style="endArrow=classic;html=1;" edge="1" parent="1" source="D4" target="P4"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p4_d6" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P4" target="D6"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p4_d7" style="endArrow=classic;html=1;" edge="1" parent="1" source="P4" target="D7"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p4_d11" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P4" target="D11"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p5_d1" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p5_d2" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D2"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p5_d3" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D3"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p5_d4" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D4"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p5_d6" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D6"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p5_d7" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D7"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p5_d9" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D9"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p5_d11" style="endArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D11"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_outbox_in" value="F33" style="endArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D10"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_d10_p6" value="F33" style="endArrow=classic;html=1;" edge="1" parent="1" source="D10" target="P6"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p6_d11" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P6" target="D11"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_d11_p7" value="UTC Crons" style="endArrow=classic;html=1;" edge="1" parent="1" source="D11" target="P7"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p7_d10" value="F33" style="endArrow=classic;html=1;" edge="1" parent="1" source="P7" target="D10"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p7_d1" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P7" target="D1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p7_d3" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P7" target="D3"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p7_d4" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P7" target="D4"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p7_d8" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P7" target="D8"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="E9_l1" value="E9: Admin Alert Channel" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#f8cecc;strokeColor=#b85450;fontStyle=1;" vertex="1" parent="1">
          <mxGeometry x="1240" y="520" width="180" height="55" as="geometry"/>
        </mxCell>
        <mxCell id="f_p6_e9" value="F37" style="endArrow=classic;html=1;" edge="1" parent="1" source="P6" target="E9_l1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_p1_p6" value="F35" style="endArrow=classic;html=1;" edge="1" parent="1" source="P1" target="P6"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="f_p6_p1" value="F36" style="endArrow=classic;html=1;" edge="1" parent="1" source="P6" target="P1"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p1_d7" style="endArrow=classic;html=1;" edge="1" parent="1" source="P1" target="D7"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p2_d7" style="endArrow=classic;html=1;" edge="1" parent="1" source="P2" target="D7"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p3_d7" style="endArrow=classic;html=1;" edge="1" parent="1" source="P3" target="D7"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p3_d2" style="endArrow=classic;html=1;" edge="1" parent="1" source="P3" target="D2"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p5_d8" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P5" target="D8"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="s_p7_d2" style="endArrow=classic;startArrow=classic;html=1;" edge="1" parent="1" source="P7" target="D2"><mxGeometry relative="1" as="geometry"/></mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

---

## 10. Validation Report

- **Flow ID Consistency (`F01`–`F38`):** **PASS** — Context-level flows are `F01`–`F32`, `F37`, `F38`; internal flows are `F33`–`F36`. IDs match across Sections 1, 5, 6, 8 (Mermaid) and 9 (Draw.io).
- **Level 0 ↔ Level 1 Balancing:** **PASS** — All 9 External Entities (`E1`–`E9`) and every context flow balance 1:1 between Level 0 and Level 1 in text, Mermaid and Draw.io (new: `E9` Admin Alert Channel with `F37`, and `F38` Buyer Sale Confirmation).
- **Level 1 ↔ Level 2 Balancing:** **PASS** — All 16 Level 2 sub-processes (`P2.1`–`P2.5`, `P3.1`–`P3.6`, `P5.1`–`P5.5`) are in Section 6.2 and drawn in Section 8.3 with boundary entities and stores.
- **DFD Rule & Anomaly Checks:**
  - **No External Entity → External Entity flows:** PASS.
  - **No Data Store → Data Store direct flows:** PASS (all cross-store work runs through `P1`–`P7`).
  - **No Black Holes:** PASS (`P6` outputs `F12`, `F26`, `F28`, `F36`, `F37`; `P7` outputs `F33` plus store updates).
  - **No Miracles:** PASS (`P5` reads `D9` and `D3`; `P3` reads `D2` for KMS hashing; `P1` reads `F36` before returning the OTP result; every writer of `fraud_signals` (`P1`, `P2`, `P3`, `P4`) has a `D7` output).
  - **Unidirectional context flows:** PASS.
- **Architecture Revision 6 Alignment:**
  - **Manual KYC Only (Revision 4):** Confirmed — zero Porichoy/EC or e-KYC vendor external entities; `P2` uses GCP CMEK (`D3`) + Cloud KMS `MacSign` (`D2`).
  - **Flat Fee per Sold Ad (Revision 5):** Confirmed — `E7` connects exclusively to `P3.5` and `D8` (`seller_fee_invoices`, `seller_fee_credits`), with zero buyer-to-seller escrow flows.
  - **Durable revocation (Revision 6):** Confirmed — `sessions` live in `D1`; `D11` is a rebuildable cache.
  - **Synchronous OTP (Revision 6):** Confirmed — `P1` ↔ `P6` via `F35`/`F36`, not the outbox.
  - **Fee-evasion control (Revision 6):** Confirmed — `P3.6` and `F38` implement buyer-confirmed sales; `FEE_INVOICE` disputes route through `P5.4` and `D8`.
- **Overall DFD Validation Verdict:** **VALID & BALANCED** (Revision 6 findings resolved).
