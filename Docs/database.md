# Database Design Specification: Becha-Kena

> **Database Engine:** MongoDB Atlas (replica set M10+ in production for multi-document ACID transactions, Atlas Search and TTL indexes), deployed on GCP in the same region as the API (see [Architecture.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Architecture.md) Section 14)  
> **ODM:** Mongoose (TypeScript)  
> **Source specifications:** [dfd.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/dfd.md) (Revision 6), [Architecture.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Architecture.md) (Revision 6), [PRD.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/PRD.md) (Revision 6)  
> **Companion stores (not MongoDB):** `D3` Google Cloud Storage (CMEK private KYC bucket) and Cloud KMS (HMAC key), `D5` Cloudflare R2 (public listing media), `D11` Redis + BullMQ (cache only for sessions and bans, rate limits, `Idempotency-Key`, queues).
>
> **Design rules used throughout this file**
> 1. MongoDB partial indexes do **not** support `$ne`. Every "unique while live" rule uses an explicit boolean flag (`phone_active`, `nid_active`, `is_open`, `is_live`) that the service sets and clears in the same transaction as the status change.
> 2. Never use `sparse` on a nullable field that Mongoose may store as `null`; use a partial index on `$type: "string"` instead.
> 3. Draft listings are allowed to be incomplete: the validator applies only when `status != DRAFT`.
> 4. Denormalised counters (`active_slot_count`) are changed only by one service function inside a transaction and are reconciled daily.
> 5. MongoDB is authoritative for bans and sessions; Redis is a rebuildable cache.

---

## 1. Collection List (32 collections mapped to DFD stores)

| # | Collection | DFD store | Purpose | Retention / write pattern |
| :-: | :--- | :---: | :--- | :--- |
| 1 | `users` | `D1` | Buyer and seller accounts, verification state, slot count, trusted devices | OLTP; soft-deleted (`DELETED`) |
| 2 | `admin_users` | `D1` | Support Admin and Super Admin identities (separate from `users`) | Low-write |
| 3 | `devices` | `D1` | Device fingerprints, trust, multi-account signals | Upsert on login |
| 4 | `consents` | `D1` | Versioned legal consent proofs | Append-only |
| 5 | `sessions` | `D1` | Durable refresh-token and revocation state | TTL on `expires_at` |
| 6 | `app_config` | `D1` | Flat fee, caps, TTLs, VAT, invoice sequence | Low-write; audited |
| 7 | `kyc_submissions` | `D2` | Manual KYC, step-up, migration and dispute packages, claim locks | Files purged 7d / 30d; evidence pack kept per policy |
| 8 | `kyc_attempts` | `D2` | Rejection caps and reviewer minutes | Append-only |
| 9 | `banned_nid_hashes` | `D2` | Permanent HMAC blocklist (hash only, no plaintext) | Permanent unless four-eyes overturn |
| 10 | `nid_disputes` | `D2` | Identity-theft claims (A.8 / D.11) | Low-write |
| 11 | `listings` | `D4` | Ads for Smartphones, Laptops, Electronics | Atlas Search indexed |
| 12 | `listing_revisions` | `D4` | Immutable edit history after the first chat | Append-only |
| 13 | `listing_imei` | `D4` | Keyed-hash IMEIs + last 4 digits | Written on phone publish |
| 14 | `stolen_imei_reports` | `D4` | Victim-reported stolen IMEI hashes | Lookup on publish |
| 15 | `photo_hashes` | `D4` | Perceptual hashes for cross-seller duplicate detection | Lookup on publish/edit |
| 16 | `locations` | `D4` | City/Area taxonomy | Reference data |
| 17 | `chat_threads` | `D6` | 1:1 verified conversations with `lock_flags[]` | High read/write |
| 18 | `messages` | `D6` | Plain-text messages | TTL via `expire_at` (12 months, held for cases) |
| 19 | `blocks` | `D6` | Directed blocks | Low-write |
| 20 | `moderation_cases` | `D7` | One open case per reported user | Atomic 15 min claim |
| 21 | `reports` | `D7` | Individual reports linked to a case | Append-only |
| 22 | `strikes` | `D7` | 12-month strike ladder (keyed to `nid_hash`) | Append-only |
| 23 | `enforcement_proposals` | `D7` | Four-eyes ban/overturn proposals (24h expiry) | Short-lived |
| 24 | `appeals` | `D7` | Suspension, ban, listing-removal and fee-invoice appeals | 90-day window (7 days for fee invoices) |
| 25 | `fraud_signals` | `D7` | Automated alerts (scam keywords, re-registration, evasion, takeover, drift) | Append-only |
| 26 | `legal_requests` | `D7` | Law-enforcement disclosure log (D.10) | Append-only |
| 27 | `seller_fee_invoices` | `D8` | Flat-fee invoices with number, VAT and gateway data | ACID with Mark Sold / webhook |
| 28 | `seller_fee_credits` | `D8` | 1-ad credits (Undo Sold on a paid invoice, duplicate payment) | Auto-applied on next sale |
| 29 | `sale_confirmations` | `D8` | Buyer-confirmed sale prompts (fee-evasion control) | 7-day prompts |
| 30 | `audit_logs` | `D9` | Immutable admin and PII-access trail | Append-only (`insert` + `find` only) |
| 31 | `notifications` | `D10` | In-app inbox | TTL 90 days |
| 32 | `outbox_events` | `D10` | Transactional outbox | TTL 7 days after processing |

---

## 2. Schema Design (field by field)

### 2.1 Identity, Sessions and Configuration (`D1`)
- **`users`**
  - `_id`; `phone_number` (`+8801[3-9]\d{8}`); `phone_active` (Bool, default `true`; set `false` on deletion, lost-SIM migration and recycled-SIM release); `phone_released_at` (Date|null, audit only)
  - `display_name` (3-30); `verified_first_name` (from admin-confirmed NID, shown beside the badge)
  - `role` (`USER`); `status` (`UNVERIFIED`, `KYC_PENDING_MANUAL`, `VERIFIED`, `SUSPENDED`, `BANNED`, `DELETED`)
  - `nid_hash` (Cloud KMS `MacSign` hex|null); `nid_hash_key_v` (Number); `nid_active` (Bool, `true` while `nid_hash` is set and the account is not deleted); `nid_ref_encrypted` (CMEK-encrypted NID reference for legal export, present on `VERIFIED`/`SUSPENDED`/`BANNED` only, nulled on deletion)
  - `verified_at`; `suspended_until`; `suspension_reason`; `deleted_at`
  - `active_slot_count` (0-5); `lifetime_kyc_attempts`; `trusted_device_ids[]`
  - `risk_flags[]` (`POSSIBLE_TAKEOVER`); `last_login_at` (drives the 30-day idle step-up rule); `last_active_at`
  - `pending_intent`: `{ action: POST_AD|MESSAGE_SELLER, listing_id, expires_at }` (kept 7 days for return-to-action)
  - `default_city`, `default_area`; `created_at`, `updated_at`
- **`admin_users`**: `email` (unique), `full_name`, `role` (`SUPPORT_ADMIN`|`SUPER_ADMIN`), `password_hash` (Argon2id), `totp_secret_encrypted`, `backup_codes_hash[]`, `status` (`ACTIVE`|`DEACTIVATED`), `linked_user_id` (recusal), `failed_login_count`, `locked_until`, `created_at`.
- **`devices`**: `user_id`, `fingerprint_hash`, `platform` (`WEB`|`ANDROID`|`IOS`), `trusted`, `first_seen_at`, `last_seen_at`, `ip_subnet_hash`.
- **`consents`**: `user_id`, `doc_type` (`TERMS`|`PRIVACY`|`KYC_BIOMETRIC`), `version`, `accepted_at_utc`, `ip_address`, `device_id`.
- **`sessions`**: `user_id`, `refresh_hash` (unique), `family_id` (rotation chain), `device_id`, `scope` (`FULL`|`STEPUP_PENDING`|`SUSPENDED_READONLY`|`APPEAL_ONLY`), `revoked_at`, `revoke_reason`, `expires_at`, `last_used_at`, `created_at`. Refresh rotation, logout, suspension, ban and deletion set `revoked_at`; reuse of a rotated token revokes the whole `family_id`.
- **`app_config`**: `key` (unique), `value` (Mixed), `updated_by`, `updated_at`. Keys: `flat_fee_bdt` (**no default; launch blocker**), `fee_by_category` (optional overrides), `vat_percent`, `max_active_slots` (5), `listing_ttl_days` (30), `kyc_rejection_cap_30d` (3), `kyc_rejection_cap_lifetime` (6), `invoice_seq` (counter).

### 2.2 Manual KYC and Identity Security (`D2`)
- **`kyc_submissions`**
  - `user_id`; `submission_type` (`NEW`|`RESUBMIT`|`STEP_UP`|`MIGRATION`|`DISPUTE`); `status` (`PENDING`|`APPROVED`|`REJECTED`|`RECAPTURE_REQUESTED`|`ESCALATED`|`CANCELLED`); `is_open` (Bool; `true` for `PENDING`, `RECAPTURE_REQUESTED`, `ESCALATED`)
  - `front_key`, `back_key`, `video_key` (GCP object keys); `evidence_pack`: `{ front_key, still_key, retained_until|null }` (set on approval)
  - `challenge_code` (4 digits), `challenge_expires_at`
  - `typed_fields_encrypted`, `admin_confirmed_fields_encrypted` (nulled when files are purged), `fields_purged_at`
  - `flags[]` (`DUPLICATE_NID`, `BANNED_NID`, `STEP_UP_HASH_MISMATCH`)
  - `checklist`: `{ card_genuine, card_matches_video, face_matches_card, code_spoken, fields_match, age_18_plus, year_prefix_valid }`
  - `claimed_by`, `claim_expires_at`, `reviewer_id`, `decision_at`, `reject_reason`, `review_minutes`, `qa_sampled`, `qa_reviewer_id`
  - `retention_purge_at` (NID back + video), `created_at`, `updated_at`
- **`kyc_attempts`**: `user_id`, `submission_id`, `device_id`, `ip_address`, `outcome` (`SUBMITTED`|`APPROVED`|`REJECTED`|`RECAPTURE`|`FORGERY`|`UNDERAGE`), `review_minutes`, `created_at`.
- **`banned_nid_hashes`**: `nid_hash` (unique), `key_version`, `original_user_id`, `proposal_id`, `banned_by_admin_id`, `approved_by_admin_id`, `reason_code`, `created_at`. Only the hash is stored; old key versions stay usable for verification (dual-version lookup).
- **`nid_disputes`**: `claimant_user_id`, `submission_id`, `nid_hash`, `evidence_keys[]`, `status` (`OPEN`|`IN_REVIEW`|`RESOLVED_TRUE_OWNER`|`REJECTED`), `decided_by`, `created_at`.

### 2.3 Listings and Integrity (`D4`)
- **`listings`**
  - `seller_id`; `category` (`SMARTPHONES`|`LAPTOPS`|`ELECTRONICS`); `title` (10-80); `description` (20-1500); `price_bdt` (integer 100-5,000,000); `negotiable`; `condition` (`BRAND_NEW`|`LIKE_NEW`|`GOOD`|`FAIR`)
  - `specs` (per category: Smartphones `{brand, model, storage, ram, box_charger_included, imei_last4}`, Laptops `{brand, model, processor, ram, storage, screen_size}`, Electronics `{sub_type, brand, model}`); `city`, `area`; `photos[]` (`{url, thumb_url, r2_key, phash}`, 2-6 when not a draft)
  - `status` (`DRAFT`, `PENDING_CHECK`, `REJECTED`, `FLAGGED_REVIEW`, `ACTIVE`, `SOLD`, `EXPIRED`, `DELETED_BY_SELLER`, `REMOVED_BY_ADMIN`, `HIDDEN_SUSPENSION`)
  - `slot_held` (Bool; `true` in `PENDING_CHECK`, `FLAGGED_REVIEW`, `ACTIVE`, `HIDDEN_SUSPENSION`); `hidden_reason` (`SUSPENSION`|`TAKEOVER_CHECK`|null); `reject_reason`; `reject_retries` (0-2)
  - `has_chats`, `edited_after_chat`; `sold_at`, `sold_to_user_id`; `sale_source` (`SELLER`|`BUYER_CONFIRMED`|null); `sale_prompt_sent_at`
  - `published_at`, `expires_at`, `created_at`, `updated_at`
- **`listing_revisions`**: `listing_id`, `editor_id`, `changed_fields[]`, `before`, `after`, `created_at`.
- **`listing_imei`**: `imei_hash`, `imei_last4`, `listing_id`, `seller_id`, `is_active`, `created_at`.
- **`stolen_imei_reports`**: `imei_hash`, `reporter_id`, `case_ref`, `status` (`ACTIVE`|`CLEARED`), `created_at`.
- **`photo_hashes`**: `phash` (64-bit hex), `phash_prefix` (16-bit bucket), `listing_id`, `seller_id`, `created_at`.
- **`locations`**: `city`, `area`, `active`.

### 2.4 Chat and Blocks (`D6`)
- **`chat_threads`**: `listing_id`, `buyer_id`, `seller_id`, `lock_flags[]` (`BLOCKED_BY_BUYER`, `BLOCKED_BY_SELLER`, `LISTING_CLOSED:<reason>`, `PARTY_RESTRICTED`), `listing_snapshot` (`{title, price_bdt, thumb_url, condition}`), `two_sided` (Bool, set when both parties have sent a message), `last_message_at`, `created_at`. Effective status is derived (empty flags = `ACTIVE`).
- **`messages`**: `thread_id`, `sender_id`, `body` (1-1000 plain text), `read_at`, `expire_at` (Date|null; TTL; `null` while the thread is on hold), `created_at`.
- **`blocks`**: `blocker_id`, `blocked_id`, `created_at`.

### 2.5 Moderation, Appeals and Legal (`D7`)
- **`moderation_cases`**: `subject_user_id`, `sub_items[]` (`{target_type, target_id, report_count}`), `priority` (`HIGH`|`MEDIUM`|`LOW`), `priority_rank` (1-3), `status` (`OPEN`|`IN_REVIEW`|`ESCALATED_SUPER_ADMIN`|`ACTION_TAKEN`|`DISMISSED`), `is_open` (Bool), `report_count`, `claimed_by`, `claim_expires_at`, `sla_deadline_at`, `sla_warned_at`, `created_at`, `updated_at`.
- **`reports`**: `case_id`, `reporter_id`, `subject_user_id`, `target_type` (`LISTING`|`USER`|`CHAT`), `target_id`, `reason_code`, `note` (<=500), `bad_faith`, `created_at`.
- **`strikes`**: `user_id`, `nid_hash`, `case_id`, `reason_code`, `issued_by_admin_id`, `expires_at` (+12 months), `created_at`.
- **`enforcement_proposals`**: `type` (`PERMANENT_BAN`|`BAN_OVERTURN`), `target_user_id`, `case_id`, `proposer_id`, `approver_id`, `justification`, `status` (`PENDING`|`APPROVED`|`REJECTED`|`EXPIRED`), `expires_at` (+24h), `created_at`. Legal disclosures are not proposals; their approvals live in `legal_requests`.
- **`appeals`**: `user_id`, `enforcement_type` (`SUSPENSION`|`PERMANENT_BAN`|`LISTING_REMOVAL`|`FEE_INVOICE`), `enforcement_id`, `issued_by_admin_id`, `statement` (<=1000), `evidence_keys[]` (max 3), `status` (`OPEN`|`IN_REVIEW`|`APPROVED`|`REJECTED`), `reviewer_admin_id`, `decision_note`, `filed_at`, `decided_at`. Filing window: 90 days (7 days for `FEE_INVOICE`).
- **`fraud_signals`**: `type` (`BANNED_NID_REREG`, `SCAM_KEYWORD`, `FEE_EVASION_SUSPECTED`, `ADMIN_ANOMALY`, `DEVICE_CLUSTER`, `POSSIBLE_TAKEOVER`, `STOLEN_IMEI_MATCH`, `SLOT_DRIFT`), `subject_id`, `score`, `metadata`, `resolved`, `created_at`. Writers: `P1` (device cluster, takeover), `P2` (re-registration), `P3` (stolen IMEI, evasion, drift), `P4` (scam keywords).
- **`legal_requests`**: `authority`, `case_ref`, `target_user_id`, `scope_fields[]`, `approvals[]` (`{admin_id, role, approved_at}`), `legal_signoff_ref`, `status` (`OPEN`|`DISCLOSED`|`REJECTED`), `disclosure_receipt`, `created_at`.

### 2.6 Billing, Audit and Messaging (`D8`, `D9`, `D10`)
- **`seller_fee_invoices`**: `invoice_number` (unique, sequential), `seller_id`, `listing_id`, `base_bdt`, `vat_bdt`, `total_bdt`, `status` (`PENDING`|`PAID`|`VOIDED`|`OVERDUE`), `is_live` (Bool; `true` for `PENDING`/`OVERDUE`/`PAID`, `false` for `VOIDED`), `sale_source`, `credit_applied_id`, `gateway_provider` (`SSLCOMMERZ`|`BKASH`|`CREDIT`|null), `gateway_tx_id` (string|null), `last_reconciled_at`, `dispute`: `{ status, opened_at, until }`, `due_at` (+7 days), `paid_at`, `created_at`, `updated_at`.
- **`seller_fee_credits`**: `seller_id`, `source_invoice_id`, `reason` (`UNDO_SOLD`|`DUPLICATE_PAYMENT`), `status` (`AVAILABLE`|`APPLIED`), `applied_listing_id`, `created_at`.
- **`sale_confirmations`**: `listing_id`, `buyer_id`, `seller_id`, `status` (`PROMPTED`|`CONFIRMED`|`DECLINED`|`EXPIRED`|`DISPUTED`|`VOIDED`), `prompted_at`, `answered_at`, `dispute_until`.
- **`audit_logs`**: `timestamp_utc`, `admin_id`, `admin_role`, `action_type` (e.g. `ADMIN_LOGIN_SUCCESS`, `KYC_RECORD_VIEWED`, `KYC_APPROVED`, `CHAT_VIEWED`, `USER_SUSPENDED`, `USER_NID_BANNED`, `APPEAL_DECIDED`, `LEGAL_DISCLOSURE`, `CONFIG_CHANGED`), `target_type`, `target_id`, `reason_code`, `ip_address`, `metadata`.
- **`notifications`**: `user_id`, `type` (`N-02`..`N-26`), `title`, `body`, `deep_link`, `read_at`, `created_at` (TTL 90 days).
- **`outbox_events`**: `event_id` (UUID, unique), `event_type`, `payload`, `status`, `attempts`, `processed_at`, `created_at`. OTP SMS (`N-01`) never uses the outbox (synchronous path).

---

## 3. Relationships

| Parent | Child | Cardinality | Reference and integrity rule |
| :--- | :--- | :---: | :--- |
| `users` | `listings` | 1:N | `listings.seller_id`; `active_slot_count` equals the number of `slot_held` listings (reconciled daily). |
| `users` | `kyc_submissions` | 1:N | One open submission per user (unique partial index on `is_open`). |
| `users` | `devices`, `consents`, `sessions` | 1:N | By `user_id`; `consents` append-only; `sessions` rotate by `family_id`. |
| `users` | `blocks` | M:N | Directed junction `(blocker_id, blocked_id)`. |
| `users` | `chat_threads` | 1:N twice | `buyer_id` and `seller_id`. |
| `users` | `moderation_cases` | 1:0..1 open | `subject_user_id`; one open case per reported user. |
| `users` | `strikes` | 1:N | By `user_id` and `nid_hash` so strikes survive deletion for 12 months. |
| `listings` | `listing_revisions`, `listing_imei`, `photo_hashes` | 1:N | Revisions are immutable. |
| `listings` | `chat_threads` | 1:N | Unique `(listing_id, buyer_id)`; thread embeds `listing_snapshot`. |
| `chat_threads` | `messages` | 1:N | Referenced to avoid the 16 MB limit. |
| `moderation_cases` | `reports` | 1:N | Reports are separate documents. |
| `listings` | `seller_fee_invoices` | 1:0..1 live | Unique partial index on `is_live`; `VOIDED` history kept. |
| `listings` | `sale_confirmations` | 1:N | One per `(listing_id, buyer_id)`; at most one `CONFIRMED`. |
| `seller_fee_invoices` | `seller_fee_credits` | 1:0..1 | Created on Undo Sold of a paid invoice or a duplicate payment. |
| `appeals` | `seller_fee_invoices` | N:1 | `enforcement_type = FEE_INVOICE`, `enforcement_id = invoice id`. |
| `admin_users` | `audit_logs`, `kyc_submissions`, `moderation_cases`, `enforcement_proposals`, `legal_requests` | 1:N | `admin_users.linked_user_id` enforces recusal. |

---

## 4. Index Strategy

```javascript
// ---------- D1: users, admins, devices, consents, sessions, config ----------
db.users.createIndex({ phone_number: 1 }, { unique: true, partialFilterExpression: { phone_active: true } });
db.users.createIndex({ nid_hash: 1 },     { unique: true, partialFilterExpression: { nid_active: true } });
db.users.createIndex({ status: 1, suspended_until: 1 });          // suspension auto-expiry
db.users.createIndex({ last_login_at: 1 });                        // 30-day idle step-up checks
db.admin_users.createIndex({ email: 1 }, { unique: true });
db.devices.createIndex({ user_id: 1, fingerprint_hash: 1 }, { unique: true });
db.devices.createIndex({ fingerprint_hash: 1 });                   // multi-account clustering
db.consents.createIndex({ user_id: 1, doc_type: 1, accepted_at_utc: -1 });
db.sessions.createIndex({ refresh_hash: 1 }, { unique: true });
db.sessions.createIndex({ user_id: 1, revoked_at: 1 });
db.sessions.createIndex({ family_id: 1 });
db.sessions.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
db.app_config.createIndex({ key: 1 }, { unique: true });

// ---------- D2: KYC and identity security ----------
db.banned_nid_hashes.createIndex({ nid_hash: 1 }, { unique: true });
db.kyc_submissions.createIndex({ status: 1, created_at: 1 });      // FIFO manual queue
db.kyc_submissions.createIndex({ user_id: 1 }, { unique: true, partialFilterExpression: { is_open: true } });
db.kyc_submissions.createIndex({ claim_expires_at: 1 });
db.kyc_submissions.createIndex({ retention_purge_at: 1 });
db.kyc_submissions.createIndex({ "evidence_pack.retained_until": 1 });
db.kyc_attempts.createIndex({ user_id: 1, created_at: -1 });       // 3 rejections / 30 days, lifetime 6
db.kyc_attempts.createIndex({ device_id: 1, created_at: -1 });
db.kyc_attempts.createIndex({ ip_address: 1, created_at: -1 });
db.nid_disputes.createIndex({ status: 1, created_at: 1 });
db.nid_disputes.createIndex({ nid_hash: 1, created_at: -1 });

// ---------- D4: listings and integrity ----------
db.listings.createIndex({ seller_id: 1, status: 1 });
db.listings.createIndex({ seller_id: 1, slot_held: 1 });            // slot reconciliation
db.listings.createIndex({ status: 1, expires_at: 1 });              // 30-day expiry cron
db.listings.createIndex({ status: 1, sale_prompt_sent_at: 1 });
db.listing_revisions.createIndex({ listing_id: 1, created_at: -1 });
db.listing_imei.createIndex({ imei_hash: 1, is_active: 1 });
db.stolen_imei_reports.createIndex({ imei_hash: 1, status: 1 });
db.photo_hashes.createIndex({ phash_prefix: 1, phash: 1 });
db.locations.createIndex({ city: 1, area: 1 }, { unique: true });

// ---------- D6: chat and blocks ----------
db.chat_threads.createIndex({ listing_id: 1, buyer_id: 1 }, { unique: true });
db.chat_threads.createIndex({ buyer_id: 1, last_message_at: -1 });
db.chat_threads.createIndex({ seller_id: 1, last_message_at: -1 });
db.messages.createIndex({ thread_id: 1, created_at: 1 });
db.messages.createIndex({ thread_id: 1, sender_id: 1, read_at: 1 }); // unread counts
db.messages.createIndex({ expire_at: 1 }, { expireAfterSeconds: 0 }); // null skipped = held
db.blocks.createIndex({ blocker_id: 1, blocked_id: 1 }, { unique: true });

// ---------- D7: moderation, appeals, legal ----------
db.moderation_cases.createIndex({ status: 1, priority_rank: 1, created_at: 1 });
db.moderation_cases.createIndex({ subject_user_id: 1 }, { unique: true, partialFilterExpression: { is_open: true } });
db.moderation_cases.createIndex({ sla_deadline_at: 1 });
db.reports.createIndex({ case_id: 1 });
db.reports.createIndex({ reporter_id: 1, target_id: 1, created_at: -1 }); // 24h dedup
db.strikes.createIndex({ user_id: 1, expires_at: 1 });
db.strikes.createIndex({ nid_hash: 1, expires_at: 1 });
db.enforcement_proposals.createIndex({ status: 1, expires_at: 1 });
db.appeals.createIndex({ status: 1, enforcement_type: 1, filed_at: 1 });
db.appeals.createIndex({ user_id: 1, enforcement_id: 1 }, { unique: true }); // one appeal per action
db.fraud_signals.createIndex({ type: 1, resolved: 1, created_at: -1 });
db.fraud_signals.createIndex({ subject_id: 1, created_at: -1 });
db.legal_requests.createIndex({ status: 1, created_at: -1 });

// ---------- D8: billing ----------
db.seller_fee_invoices.createIndex({ invoice_number: 1 }, { unique: true });
db.seller_fee_invoices.createIndex({ listing_id: 1 }, { unique: true, partialFilterExpression: { is_live: true } });
db.seller_fee_invoices.createIndex({ seller_id: 1, status: 1, due_at: 1 });
db.seller_fee_invoices.createIndex({ status: 1, last_reconciled_at: 1 });
db.seller_fee_invoices.createIndex({ gateway_tx_id: 1 }, { unique: true, partialFilterExpression: { gateway_tx_id: { $type: "string" } } });
db.seller_fee_credits.createIndex({ seller_id: 1, status: 1, created_at: 1 });
db.sale_confirmations.createIndex({ listing_id: 1, buyer_id: 1 }, { unique: true });
db.sale_confirmations.createIndex({ listing_id: 1 }, { unique: true, partialFilterExpression: { status: "CONFIRMED" } });
db.sale_confirmations.createIndex({ status: 1, prompted_at: 1 });

// ---------- D9 / D10: audit, notifications, outbox ----------
db.audit_logs.createIndex({ admin_id: 1, timestamp_utc: -1 });
db.audit_logs.createIndex({ target_id: 1, timestamp_utc: -1 });
db.notifications.createIndex({ user_id: 1, created_at: -1 });
db.notifications.createIndex({ created_at: 1 }, { expireAfterSeconds: 7776000 });  // 90 days
db.outbox_events.createIndex({ event_id: 1 }, { unique: true });
db.outbox_events.createIndex({ status: 1, created_at: 1 });
db.outbox_events.createIndex({ processed_at: 1 }, { expireAfterSeconds: 604800 }); // 7 days
```

**Atlas Search index `listings_search_idx`** (all statuses are indexed; the query filters `status = ACTIVE`):
```json
{
  "mappings": {
    "dynamic": false,
    "fields": {
      "title": { "type": "string", "analyzer": "lucene.standard" },
      "description": { "type": "string", "analyzer": "lucene.standard" },
      "category": { "type": "token" },
      "city": { "type": "token" },
      "area": { "type": "token" },
      "condition": { "type": "token" },
      "status": { "type": "token" },
      "price_bdt": { "type": "number" },
      "published_at": { "type": "date" }
    }
  }
}
```
> **Version note:** Partial filters above use only equality, `$type` and boolean flags, which every supported Atlas version accepts. Do not rewrite them with `$ne`, `$or` or `$in`.

---

## 5. Validation Rules

### 5.1 `$jsonSchema` validators
```javascript
// listings: full validation only when the listing is not a draft
db.runCommand({
  collMod: "listings",
  validator: {
    $or: [
      { status: "DRAFT" },
      { $jsonSchema: {
          bsonType: "object",
          required: ["seller_id", "category", "title", "description", "price_bdt", "condition", "city", "area", "photos", "status"],
          properties: {
            category: { enum: ["SMARTPHONES", "LAPTOPS", "ELECTRONICS"] },
            title: { bsonType: "string", minLength: 10, maxLength: 80 },
            description: { bsonType: "string", minLength: 20, maxLength: 1500 },
            price_bdt: { bsonType: "number", multipleOf: 1, minimum: 100, maximum: 5000000 },
            condition: { enum: ["BRAND_NEW", "LIKE_NEW", "GOOD", "FAIR"] },
            photos: { bsonType: "array", minItems: 2, maxItems: 6 },
            reject_retries: { bsonType: "number", minimum: 0, maximum: 2 }
          } } }
    ]
  },
  validationAction: "error"
});

// users: status and slot bounds
db.runCommand({
  collMod: "users",
  validator: { $jsonSchema: { bsonType: "object", required: ["phone_number", "status"],
    properties: {
      status: { enum: ["UNVERIFIED", "KYC_PENDING_MANUAL", "VERIFIED", "SUSPENDED", "BANNED", "DELETED"] },
      active_slot_count: { bsonType: "number", minimum: 0, maximum: 5 } } } }
});

// seller_fee_invoices: money fields
db.runCommand({
  collMod: "seller_fee_invoices",
  validator: { $jsonSchema: { bsonType: "object",
    required: ["invoice_number", "seller_id", "listing_id", "base_bdt", "vat_bdt", "total_bdt", "status", "is_live", "due_at"],
    properties: {
      status: { enum: ["PENDING", "PAID", "VOIDED", "OVERDUE"] },
      base_bdt: { bsonType: "number", minimum: 0 },
      vat_bdt: { bsonType: "number", minimum: 0 },
      total_bdt: { bsonType: "number", minimum: 0 } } } }
});
```

### 5.2 Domain rules enforced in the service layer
- **Phone and NID:** `+8801[3-9]\d{8}`; Bangla digits normalised; NID `^(\d{10}|\d{13}|\d{17})$`; `18 <= age <= 120` in `Asia/Dhaka`; 17-digit year prefix check.
- **IMEI:** 15 digits with Luhn check before hashing.
- **Per-category `specs`:** validated by Zod at the API (the database stores `specs` as a flexible object).
- **Slots and billing:** `active_slot_count <= 5`; zero `OVERDUE` invoices for `Post Ad` and `Renew`; no `PENDING`/`OVERDUE` invoice for account deletion; `flat_fee_bdt` must exist in `app_config` before `Mark as Sold`.
- **Governance:** `proposer_id != approver_id`; `reviewer_admin_id != issued_by_admin_id`; appeal within 90 days (7 for `FEE_INVOICE`); all seven checklist booleans `true` before KYC approval; `sold_to_user_id` must be a participant of a thread on that listing.
- **Deletion guard:** blocked while `SUSPENDED` or while any open case, appeal, proposal or unpaid invoice exists.

---

## 6. Aggregation Pipelines

### 6.1 Search with filters, deep pagination and seller badge (`P3.1`)
```javascript
db.listings.aggregate([
  { $search: {
      index: "listings_search_idx",
      compound: {
        must: [{ text: { query: "iPhone 14", path: ["title", "description"] } }],
        filter: [
          { equals: { path: "status", value: "ACTIVE" } },
          { equals: { path: "category", value: "SMARTPHONES" } },
          { equals: { path: "city", value: "Dhaka" } },
          { equals: { path: "area", value: "Dhanmondi" } },
          { range: { path: "price_bdt", gte: 40000, lte: 95000 } }
        ]
      },
      sort: { published_at: -1 },
      searchAfter: lastPaginationToken || undefined
  } },
  { $match: { _id: { $nin: redisBlockedListingIds } } },
  { $limit: 20 },
  { $lookup: { from: "users", localField: "seller_id", foreignField: "_id",
      pipeline: [{ $project: { verified_first_name: 1, display_name: 1 } }], as: "seller" } },
  { $unwind: "$seller" },
  { $addFields: { paginationToken: { $meta: "searchSequenceToken" } } }
]);
```

### 6.2 Inbox with unread count and derived lock state (`P4`)
```javascript
db.chat_threads.aggregate([
  { $match: { $or: [{ buyer_id: currentUserId }, { seller_id: currentUserId }] } },
  { $sort: { last_message_at: -1 } }, { $limit: 30 },
  { $lookup: { from: "messages", let: { tid: "$_id" },
      pipeline: [
        { $match: { $expr: { $and: [{ $eq: ["$thread_id", "$$tid"] }, { $ne: ["$sender_id", currentUserId] }, { $eq: ["$read_at", null] }] } } },
        { $count: "unread" }
      ], as: "unread_meta" } },
  { $addFields: {
      unread_count: { $ifNull: [{ $arrayElemAt: ["$unread_meta.unread", 0] }, 0] },
      derived_status: { $switch: { branches: [
        { case: { $in: ["PARTY_RESTRICTED", "$lock_flags"] }, then: "LOCKED_MODERATION" },
        { case: { $or: [{ $in: ["BLOCKED_BY_BUYER", "$lock_flags"] }, { $in: ["BLOCKED_BY_SELLER", "$lock_flags"] }] }, then: "BLOCKED" },
        { case: { $gt: [{ $size: "$lock_flags" }, 0] }, then: "READ_ONLY_LISTING_CLOSED" }
      ], default: "ACTIVE" } } } },
  { $project: { unread_meta: 0 } }
]);
```
(The `messages (thread_id, sender_id, read_at)` index serves the unread lookup.)

### 6.3 Reviewer workload and revenue KPIs
```javascript
// Reviewer minutes per decision type (approved AND rejected work counts)
db.kyc_attempts.aggregate([
  { $match: { created_at: { $gte: monthStartUtc }, review_minutes: { $ne: null } } },
  { $group: { _id: "$outcome", decisions: { $sum: 1 }, minutes: { $sum: "$review_minutes" } } }
]);
// Paid fee revenue by gateway
db.seller_fee_invoices.aggregate([
  { $match: { status: "PAID", paid_at: { $gte: monthStartUtc } } },
  { $group: { _id: "$gateway_provider", invoices: { $sum: 1 }, total_bdt: { $sum: "$total_bdt" } } }
]);
```

### 6.4 Slot reconciliation (`slot-reconcile-cron`)
```javascript
db.listings.aggregate([
  { $match: { slot_held: true } },
  { $group: { _id: "$seller_id", held: { $sum: 1 } } },
  { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u" } },
  { $unwind: "$u" },
  { $match: { $expr: { $ne: ["$u.active_slot_count", "$held"] } } },
  { $project: { held: 1, recorded: "$u.active_slot_count" } }
]);
// Sellers with active_slot_count > 0 but no held listings are caught by a second pass on users.
```

### 6.5 Fee-evasion detector and KYC rejection cap
```javascript
// Sellers who deleted/let expire many listings with two-sided chats and no sale in 60 days
db.chat_threads.aggregate([
  { $match: { two_sided: true } },
  { $lookup: { from: "listings", localField: "listing_id", foreignField: "_id", as: "l" } }, { $unwind: "$l" },
  { $match: { "l.status": { $in: ["DELETED_BY_SELLER", "EXPIRED"] }, "l.sale_source": null, "l.updated_at": { $gte: sixtyDaysAgo } } },
  { $group: { _id: "$l.seller_id", listings: { $addToSet: "$l._id" } } },
  { $match: { $expr: { $gte: [{ $size: "$listings" }, 3] } } }
]);
// Rejections in the last 30 days for one user
db.kyc_attempts.countDocuments({ user_id, outcome: { $in: ["REJECTED", "FORGERY"] }, created_at: { $gte: thirtyDaysAgo } });
```

### 6.6 Atomic admin queue claim (no double claiming, with recusal)
```javascript
db.moderation_cases.findOneAndUpdate(
  { status: { $in: queueStatusesForRole }, subject_user_id: { $ne: adminLinkedUserId },
    $or: [{ claim_expires_at: null }, { claim_expires_at: { $lt: nowUtc } }] },
  { $set: { status: "IN_REVIEW", claimed_by: adminId, claim_expires_at: in15Min } },
  { sort: { priority_rank: 1, created_at: 1 }, returnDocument: "after" }
);
```

---

## 7. Multi-Document ACID Transactions (`session.withTransaction`)

Every transaction also inserts its `outbox_events` (and `audit_logs` for admin actions) in the same session. Status changes on listings always go through one `transition()` function that flips `slot_held` and `$inc`s `users.active_slot_count` in that session.

| ID | Operation | Mutations in one transaction | Outbox events |
| :-: | :--- | :--- | :--- |
| **T1** | Publish listing | Check zero `OVERDUE` invoices; `users.findOneAndUpdate({_id, active_slot_count:{$lt:5}}, {$inc:{active_slot_count:1}})`; insert `listings` (`PENDING_CHECK`, `slot_held:true`) | `ENQUEUE_LISTING_AUTO_CHECK` |
| **T2** | Mark as Sold (seller) | `listings` to `SOLD` (`sold_at`, `sold_to_user_id`, `sale_source: SELLER`, `slot_held:false`); `users $inc -1`; `chat_threads.updateMany` add `LISTING_CLOSED:SOLD`; consume an `AVAILABLE` credit **or** insert `PENDING` invoice (`invoice_number` from `app_config.invoice_seq`, `base_bdt` from `app_config`, VAT, `is_live:true`, `due_at:+7d`) | `NOTIFY_CHAT_LOCK_N09`, `NOTIFY_FEE_INVOICE_N24` |
| **T3** | Undo Sold (24h) | Re-reserve slot (else listing returns `EXPIRED`); `listings` to `ACTIVE`; remove `LISTING_CLOSED:SOLD`; invoice `PENDING` to `VOIDED` (`is_live:false`) or, if `PAID`, insert `AVAILABLE` credit (`UNDO_SOLD`) | `NOTIFY_LISTING_REOPENED` |
| **T4** | KYC approve (`NEW`) | Re-check `banned_nid_hashes` and active `users.nid_hash` with the admin-confirmed HMAC; submission to `APPROVED` (`is_open:false`, evidence pack set); `users` to `VERIFIED` (`nid_hash`, `nid_active:true`, `verified_first_name`, `nid_ref_encrypted`); `kyc_attempts`; `audit_logs`; clear `pending_intent` only if expired | `NOTIFY_KYC_APPROVED_N02`, `SYNC_REDIS_USER_STATUS` |
| **T5** | KYC approve (`STEP_UP`/`MIGRATION`) | Require admin-confirmed hash equal to `users.nid_hash`; step-up: add `trusted_device_ids`, upgrade `sessions.scope`, clear `risk_flags`; migration: rebind `phone_number`, set old number `phone_active:false`, revoke all `sessions` | `NOTIFY_DEVICE_TRUSTED_N21`, `SYNC_REDIS_USER_STATUS` |
| **T6** | KYC reject / recapture / forgery | Submission status and `is_open`; `kyc_attempts` (counts toward caps; forgery counts 3); `users.lifetime_kyc_attempts $inc`; forgery also inserts `fraud_signals` and escalates to Super Admin | `NOTIFY_KYC_REJECTED_N03` |
| **T7** | Four-eyes permanent NID ban | Proposal `APPROVED` (proposer != approver, not expired); `users` to `BANNED`; insert `banned_nid_hashes`; `listings` to `REMOVED_BY_ADMIN` (release slots); chat flag `PARTY_RESTRICTED`; close case (`ACTION_TAKEN`, `is_open:false`); `strikes`; `sessions` revoke; `audit_logs` | `REVOKE_USER_SESSIONS`, `DISCONNECT_SOCKETS`, `SEND_SMS_N12`, `NOTIFY_CHAT_LOCK_N09` |
| **T8** | Ban overturn / appeal upheld | Second Super Admin approval; remove `banned_nid_hashes` row; `users` to `VERIFIED`; restore listings (`ACTIVE` if slot free and not expired, else `EXPIRED`); remove `PARTY_RESTRICTED`; appeal `APPROVED`; `audit_logs` | `NOTIFY_APPEAL_DECIDED_N13` |
| **T9** | Suspension and auto-expiry | Suspend: `users` to `SUSPENDED`, listings to `HIDDEN_SUSPENSION` (`hidden_reason: SUSPENSION`, slot kept), flag `PARTY_RESTRICTED`, revoke sessions, strike. Expiry cron: `users` to `VERIFIED`, restore listings (`ACTIVE` if not expired else `EXPIRED` and release slot), remove flag | `N11` / `N18`, `REVOKE_USER_SESSIONS` |
| **T10** | Delete / expire / admin-remove listing | `transition()` to the terminal status (release slot); `chat_threads.updateMany` add `LISTING_CLOSED:<reason>`; seller delete/expiry with two-sided chats inserts `sale_confirmations` (`PROMPTED`) | `NOTIFY_CHAT_LOCK_N09`, `NOTIFY_SALE_PROMPT_N25` |
| **T11** | Renew expired listing | Check zero `OVERDUE`; reserve slot; `EXPIRED` to `ACTIVE`; `expires_at` +30d; remove `LISTING_CLOSED:EXPIRED` | none |
| **T12** | Payment webhook (idempotent) | Match `gateway_tx_id`; invoice to `PAID` (`paid_at`); duplicate payment inserts `seller_fee_credits` (`DUPLICATE_PAYMENT`); lifts the posting block | `NOTIFY_FEE_PAID` |
| **T13** | Account deletion | Guard checks; `users` to `DELETED` (`phone_active:false`, `nid_active:false`, null `nid_hash`/`nid_ref_encrypted` unless a 12-month strike record needs the hash in `strikes` only); listings to `DELETED_BY_SELLER` (release slots); chat flags; revoke `sessions`; cancel open submission; schedule evidence-pack purge | `REVOKE_USER_SESSIONS`, `PURGE_KYC_FILES` |
| **T14** | First chat thread | Insert `chat_threads` (unique `(listing_id, buyer_id)`); set `listings.has_chats:true` (locks key fields) | `NOTIFY_NEW_CHAT_N08` |
| **T15** | Buyer-confirmed sale | First `Yes`: `sale_confirmations` to `CONFIRMED`; listing `sale_source: BUYER_CONFIRMED`; insert invoice (as T2); other prompts to `VOIDED` | `NOTIFY_SELLER_N26` |
| **T16** | Fee-invoice dispute decision | Appeal `APPROVED`: invoice to `VOIDED` (`is_live:false`), `sale_confirmations` to `VOIDED`, buyer bad-faith report if false; `REJECTED`: invoice stays; `audit_logs` | `NOTIFY_APPEAL_DECIDED_N13` |

```typescript
// T1 skeleton
await session.withTransaction(async () => {
  const overdue = await Invoice.exists({ seller_id, status: "OVERDUE" }).session(session);
  if (overdue) throw new DomainError("FEE_OVERDUE");
  const u = await User.findOneAndUpdate(
    { _id: seller_id, active_slot_count: { $lt: 5 } },
    { $inc: { active_slot_count: 1 } }, { new: true, session });
  if (!u) throw new DomainError("SLOT_LIMIT");
  await Listing.create([{ ...payload, status: "PENDING_CHECK", slot_held: true }], { session });
  await Outbox.create([{ event_id: uuid(), event_type: "ENQUEUE_LISTING_AUTO_CHECK", payload: { listing_id } }], { session });
});
```

---

## 8. Sample Data (illustrative, Bangladesh localised)

All amounts are illustrative; the real `flat_fee_bdt` is set by the owner before launch.

```json
// app_config
{ "key": "flat_fee_bdt", "value": null, "note": "launch blocker: Mark as Sold disabled until set" }
{ "key": "vat_percent", "value": 15 }
{ "key": "invoice_seq", "value": 1 }

// users
{
  "_id": { "$oid": "674b1a2c9e1f000000000001" },
  "phone_number": "+8801711223344", "phone_active": true, "phone_released_at": null,
  "display_name": "Tanvir Ahmed", "verified_first_name": "Tanvir",
  "role": "USER", "status": "VERIFIED",
  "nid_hash": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08", "nid_hash_key_v": 1, "nid_active": true,
  "active_slot_count": 1, "lifetime_kyc_attempts": 1,
  "trusted_device_ids": ["dev_fp_98ab12"], "risk_flags": [],
  "pending_intent": null,
  "last_login_at": { "$date": "2026-11-30T09:00:00Z" },
  "default_city": "Dhaka", "default_area": "Dhanmondi",
  "verified_at": { "$date": "2026-11-29T10:15:00Z" }
}

// listings: one ACTIVE (holds the slot) and one SOLD (slot released)
{
  "_id": { "$oid": "674b2b3d9e1f000000000010" },
  "seller_id": { "$oid": "674b1a2c9e1f000000000001" },
  "category": "LAPTOPS", "title": "Dell XPS 13 9310 i7 16GB 512GB",
  "description": "Used 1 year, battery health good, original charger included. Meetup in Dhanmondi.",
  "price_bdt": 98000, "negotiable": true, "condition": "GOOD",
  "specs": { "brand": "Dell", "model": "XPS 13 9310", "processor": "Core i7-1185G7", "ram": "16GB", "storage": "512GB SSD", "screen_size": "13.4in" },
  "city": "Dhaka", "area": "Dhanmondi",
  "photos": [
    { "url": "https://cdn.bechakena.com/listings/010/1.webp", "thumb_url": "https://cdn.bechakena.com/listings/010/1_t.webp", "r2_key": "listings/010/1.webp", "phash": "c1a49b3e71d28011" },
    { "url": "https://cdn.bechakena.com/listings/010/2.webp", "thumb_url": "https://cdn.bechakena.com/listings/010/2_t.webp", "r2_key": "listings/010/2.webp", "phash": "d2b13c9d40a75522" }
  ],
  "status": "ACTIVE", "slot_held": true, "hidden_reason": null,
  "has_chats": false, "reject_retries": 0, "sale_source": null,
  "published_at": { "$date": "2026-11-30T08:00:00Z" }, "expires_at": { "$date": "2026-12-30T08:00:00Z" }
}
{
  "_id": { "$oid": "674b2b3d9e1f000000000011" },
  "seller_id": { "$oid": "674b1a2c9e1f000000000001" },
  "category": "SMARTPHONES", "title": "Samsung Galaxy S23 Ultra 256GB Official",
  "price_bdt": 88000, "condition": "LIKE_NEW",
  "specs": { "brand": "Samsung", "model": "Galaxy S23 Ultra", "storage": "256GB", "ram": "12GB", "box_charger_included": true, "imei_last4": "4921" },
  "city": "Dhaka", "area": "Dhanmondi",
  "status": "SOLD", "slot_held": false, "has_chats": true, "sale_source": "SELLER",
  "sold_at": { "$date": "2026-11-30T14:00:00Z" }, "sold_to_user_id": { "$oid": "674b1a2c9e1f000000000002" }
}

// seller_fee_invoices: belongs to the SOLD listing above
{
  "_id": { "$oid": "674b9f019e1f000000000099" },
  "invoice_number": "BK-2026-000001",
  "seller_id": { "$oid": "674b1a2c9e1f000000000001" },
  "listing_id": { "$oid": "674b2b3d9e1f000000000011" },
  "base_bdt": 100, "vat_bdt": 15, "total_bdt": 115,
  "status": "PENDING", "is_live": true, "sale_source": "SELLER",
  "credit_applied_id": null, "gateway_provider": null, "gateway_tx_id": null,
  "due_at": { "$date": "2026-12-07T14:00:00Z" }, "paid_at": null
}

// sessions
{
  "user_id": { "$oid": "674b1a2c9e1f000000000001" },
  "refresh_hash": "b7e23ec29af22b0b4e41da31e868d57226121c84",
  "family_id": "fam_7c1d", "device_id": "dev_fp_98ab12", "scope": "FULL",
  "revoked_at": null, "expires_at": { "$date": "2026-12-30T09:00:00Z" }
}

// kyc_submissions (approved, evidence pack retained, bulky files already scheduled for purge)
{
  "user_id": { "$oid": "674b1a2c9e1f000000000001" }, "submission_type": "NEW",
  "status": "APPROVED", "is_open": false,
  "front_key": "kyc/001/front.jpg", "back_key": "kyc/001/back.jpg", "video_key": "kyc/001/challenge.mp4",
  "evidence_pack": { "front_key": "kyc/001/front.jpg", "still_key": "kyc/001/still.jpg", "retained_until": null },
  "challenge_code": "4821", "flags": [],
  "checklist": { "card_genuine": true, "card_matches_video": true, "face_matches_card": true, "code_spoken": true, "fields_match": true, "age_18_plus": true, "year_prefix_valid": true },
  "review_minutes": 4, "decision_at": { "$date": "2026-11-29T10:15:00Z" },
  "retention_purge_at": { "$date": "2026-12-29T10:15:00Z" }
}
```

---

## 9. Mongoose Schemas (all 32 collections)

```typescript
import { Schema, model } from "mongoose";

const OID = Schema.Types.ObjectId;
const ref = (to: string, required = false) => ({ type: OID, ref: to, required });
const ts = { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } };
const createdOnly = { timestamps: { createdAt: "created_at", updatedAt: false as const } };
const notDraft = function (this: { status: string }) { return this.status !== "DRAFT"; };
const enumArr = (values: string[]) => [{ type: String, enum: values }];

// ---------- D1 ----------
const UserSchema = new Schema({
  phone_number: { type: String, required: true, match: /^\+8801[3-9]\d{8}$/ },
  phone_active: { type: Boolean, default: true },
  phone_released_at: { type: Date, default: null },
  display_name: { type: String, required: true, minlength: 3, maxlength: 30 },
  verified_first_name: { type: String, default: null },
  role: { type: String, enum: ["USER"], default: "USER" },
  status: { type: String, enum: ["UNVERIFIED", "KYC_PENDING_MANUAL", "VERIFIED", "SUSPENDED", "BANNED", "DELETED"], default: "UNVERIFIED" },
  nid_hash: { type: String, default: null },
  nid_hash_key_v: { type: Number, default: 1 },
  nid_active: { type: Boolean, default: false },
  nid_ref_encrypted: { type: String, default: null },
  verified_at: { type: Date, default: null },
  suspended_until: { type: Date, default: null },
  suspension_reason: { type: String, default: null },
  deleted_at: { type: Date, default: null },
  active_slot_count: { type: Number, default: 0, min: 0, max: 5 },
  lifetime_kyc_attempts: { type: Number, default: 0 },
  trusted_device_ids: { type: [String], default: [] },
  risk_flags: enumArr(["POSSIBLE_TAKEOVER"]),
  last_login_at: { type: Date, default: null },
  last_active_at: { type: Date, default: null },
  pending_intent: { action: { type: String, enum: ["POST_AD", "MESSAGE_SELLER"] }, listing_id: ref("Listing"), expires_at: Date },
  default_city: { type: String, default: null },
  default_area: { type: String, default: null },
}, ts);
UserSchema.index({ phone_number: 1 }, { unique: true, partialFilterExpression: { phone_active: true } });
UserSchema.index({ nid_hash: 1 }, { unique: true, partialFilterExpression: { nid_active: true } });
UserSchema.index({ status: 1, suspended_until: 1 });
UserSchema.index({ last_login_at: 1 });
export const User = model("User", UserSchema);

const AdminUserSchema = new Schema({
  email: { type: String, required: true, unique: true },
  full_name: String,
  role: { type: String, enum: ["SUPPORT_ADMIN", "SUPER_ADMIN"], required: true },
  password_hash: { type: String, required: true },
  totp_secret_encrypted: String,
  backup_codes_hash: [String],
  status: { type: String, enum: ["ACTIVE", "DEACTIVATED"], default: "ACTIVE" },
  linked_user_id: ref("User"),
  failed_login_count: { type: Number, default: 0 },
  locked_until: Date,
}, ts);
export const AdminUser = model("AdminUser", AdminUserSchema);

const DeviceSchema = new Schema({
  user_id: ref("User", true), fingerprint_hash: { type: String, required: true },
  platform: { type: String, enum: ["WEB", "ANDROID", "IOS"] }, trusted: { type: Boolean, default: false },
  ip_subnet_hash: String, first_seen_at: Date, last_seen_at: Date,
});
DeviceSchema.index({ user_id: 1, fingerprint_hash: 1 }, { unique: true });
DeviceSchema.index({ fingerprint_hash: 1 });
export const Device = model("Device", DeviceSchema);

const ConsentSchema = new Schema({
  user_id: ref("User", true), doc_type: { type: String, enum: ["TERMS", "PRIVACY", "KYC_BIOMETRIC"], required: true },
  version: { type: String, required: true }, accepted_at_utc: { type: Date, required: true }, ip_address: String, device_id: String,
});
ConsentSchema.index({ user_id: 1, doc_type: 1, accepted_at_utc: -1 });
export const Consent = model("Consent", ConsentSchema);

const SessionSchema = new Schema({
  user_id: ref("User", true), refresh_hash: { type: String, required: true }, family_id: { type: String, required: true },
  device_id: String, scope: { type: String, enum: ["FULL", "STEPUP_PENDING", "SUSPENDED_READONLY", "APPEAL_ONLY"], default: "FULL" },
  revoked_at: { type: Date, default: null }, revoke_reason: String,
  expires_at: { type: Date, required: true }, last_used_at: Date,
}, createdOnly);
SessionSchema.index({ refresh_hash: 1 }, { unique: true });
SessionSchema.index({ user_id: 1, revoked_at: 1 });
SessionSchema.index({ family_id: 1 });
SessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
export const SessionModel = model("Session", SessionSchema);

const AppConfigSchema = new Schema({ key: { type: String, required: true, unique: true }, value: Schema.Types.Mixed, updated_by: ref("AdminUser") }, ts);
export const AppConfig = model("AppConfig", AppConfigSchema);

// ---------- D2 ----------
const KycSubmissionSchema = new Schema({
  user_id: ref("User", true),
  submission_type: { type: String, enum: ["NEW", "RESUBMIT", "STEP_UP", "MIGRATION", "DISPUTE"], required: true },
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED", "RECAPTURE_REQUESTED", "ESCALATED", "CANCELLED"], default: "PENDING" },
  is_open: { type: Boolean, default: true },
  front_key: { type: String, required: true }, back_key: { type: String, required: true }, video_key: { type: String, required: true },
  evidence_pack: { front_key: String, still_key: String, retained_until: { type: Date, default: null } },
  challenge_code: { type: String, required: true, match: /^\d{4}$/ }, challenge_expires_at: { type: Date, required: true },
  typed_fields_encrypted: { type: String, default: null }, admin_confirmed_fields_encrypted: { type: String, default: null },
  fields_purged_at: { type: Date, default: null },
  flags: enumArr(["DUPLICATE_NID", "BANNED_NID", "STEP_UP_HASH_MISMATCH"]),
  checklist: { card_genuine: Boolean, card_matches_video: Boolean, face_matches_card: Boolean, code_spoken: Boolean, fields_match: Boolean, age_18_plus: Boolean, year_prefix_valid: Boolean },
  claimed_by: ref("AdminUser"), claim_expires_at: Date, reviewer_id: ref("AdminUser"), decision_at: Date,
  reject_reason: String, review_minutes: Number, qa_sampled: { type: Boolean, default: false }, qa_reviewer_id: ref("AdminUser"),
  retention_purge_at: { type: Date, required: true },
}, ts);
KycSubmissionSchema.index({ status: 1, created_at: 1 });
KycSubmissionSchema.index({ user_id: 1 }, { unique: true, partialFilterExpression: { is_open: true } });
KycSubmissionSchema.index({ claim_expires_at: 1 });
KycSubmissionSchema.index({ retention_purge_at: 1 });
KycSubmissionSchema.index({ "evidence_pack.retained_until": 1 });
export const KycSubmission = model("KycSubmission", KycSubmissionSchema);

const KycAttemptSchema = new Schema({
  user_id: ref("User", true), submission_id: ref("KycSubmission"), device_id: String, ip_address: String,
  outcome: { type: String, enum: ["SUBMITTED", "APPROVED", "REJECTED", "RECAPTURE", "FORGERY", "UNDERAGE"], required: true }, review_minutes: Number,
}, createdOnly);
KycAttemptSchema.index({ user_id: 1, created_at: -1 });
KycAttemptSchema.index({ device_id: 1, created_at: -1 });
KycAttemptSchema.index({ ip_address: 1, created_at: -1 });
export const KycAttempt = model("KycAttempt", KycAttemptSchema);

const BannedNidHashSchema = new Schema({
  nid_hash: { type: String, required: true, unique: true }, key_version: { type: Number, default: 1 },
  original_user_id: ref("User"), proposal_id: ref("EnforcementProposal"),
  banned_by_admin_id: ref("AdminUser"), approved_by_admin_id: ref("AdminUser"), reason_code: String,
}, createdOnly);
export const BannedNidHash = model("BannedNidHash", BannedNidHashSchema);

const NidDisputeSchema = new Schema({
  claimant_user_id: ref("User", true), submission_id: ref("KycSubmission"), nid_hash: String, evidence_keys: [String],
  status: { type: String, enum: ["OPEN", "IN_REVIEW", "RESOLVED_TRUE_OWNER", "REJECTED"], default: "OPEN" }, decided_by: ref("AdminUser"),
}, createdOnly);
NidDisputeSchema.index({ status: 1, created_at: 1 });
NidDisputeSchema.index({ nid_hash: 1, created_at: -1 });
export const NidDispute = model("NidDispute", NidDisputeSchema);

// ---------- D4 ----------
const ListingSchema = new Schema({
  seller_id: ref("User", true),
  category: { type: String, enum: ["SMARTPHONES", "LAPTOPS", "ELECTRONICS"], required: [notDraft, "category required"] },
  title: { type: String, minlength: 10, maxlength: 80, required: [notDraft, "title required"] },
  description: { type: String, minlength: 20, maxlength: 1500, required: [notDraft, "description required"] },
  price_bdt: { type: Number, min: 100, max: 5000000, validate: { validator: Number.isInteger, message: "integer BDT" }, required: [notDraft, "price required"] },
  negotiable: { type: Boolean, default: false },
  condition: { type: String, enum: ["BRAND_NEW", "LIKE_NEW", "GOOD", "FAIR"], required: [notDraft, "condition required"] },
  specs: { type: Schema.Types.Mixed },                       // per-category shape validated by Zod at the API
  city: { type: String, required: [notDraft, "city required"] }, area: { type: String, required: [notDraft, "area required"] },
  photos: { type: [{ _id: false, url: String, thumb_url: String, r2_key: String, phash: String }],
            validate: { validator(this: { status: string }, v: unknown[]) { return this.status === "DRAFT" || (v.length >= 2 && v.length <= 6); }, message: "2 to 6 photos" } },
  status: { type: String, enum: ["DRAFT", "PENDING_CHECK", "REJECTED", "FLAGGED_REVIEW", "ACTIVE", "SOLD", "EXPIRED", "DELETED_BY_SELLER", "REMOVED_BY_ADMIN", "HIDDEN_SUSPENSION"], default: "DRAFT" },
  slot_held: { type: Boolean, default: false },
  hidden_reason: { type: String, enum: ["SUSPENSION", "TAKEOVER_CHECK", null], default: null },
  reject_reason: String, reject_retries: { type: Number, default: 0, min: 0, max: 2 },
  has_chats: { type: Boolean, default: false }, edited_after_chat: { type: Boolean, default: false },
  sold_at: Date, sold_to_user_id: ref("User"), sale_source: { type: String, enum: ["SELLER", "BUYER_CONFIRMED", null], default: null },
  sale_prompt_sent_at: Date, published_at: Date, expires_at: Date,
}, ts);
ListingSchema.index({ seller_id: 1, status: 1 });
ListingSchema.index({ seller_id: 1, slot_held: 1 });
ListingSchema.index({ status: 1, expires_at: 1 });
ListingSchema.index({ status: 1, sale_prompt_sent_at: 1 });
export const Listing = model("Listing", ListingSchema);

export const ListingRevision = model("ListingRevision", new Schema({
  listing_id: ref("Listing", true), editor_id: ref("User"), changed_fields: [String], before: Schema.Types.Mixed, after: Schema.Types.Mixed,
}, createdOnly).index({ listing_id: 1, created_at: -1 }));

export const ListingImei = model("ListingImei", new Schema({
  imei_hash: { type: String, required: true }, imei_last4: String, listing_id: ref("Listing", true), seller_id: ref("User", true), is_active: { type: Boolean, default: true },
}, createdOnly).index({ imei_hash: 1, is_active: 1 }));

export const StolenImeiReport = model("StolenImeiReport", new Schema({
  imei_hash: { type: String, required: true }, reporter_id: ref("User"), case_ref: String, status: { type: String, enum: ["ACTIVE", "CLEARED"], default: "ACTIVE" },
}, createdOnly).index({ imei_hash: 1, status: 1 }));

export const PhotoHash = model("PhotoHash", new Schema({
  phash: { type: String, required: true }, phash_prefix: { type: String, required: true }, listing_id: ref("Listing", true), seller_id: ref("User", true),
}, createdOnly).index({ phash_prefix: 1, phash: 1 }));

export const Location = model("Location", new Schema({ city: { type: String, required: true }, area: { type: String, required: true }, active: { type: Boolean, default: true } })
  .index({ city: 1, area: 1 }, { unique: true }));

// ---------- D6 ----------
const ChatThreadSchema = new Schema({
  listing_id: ref("Listing", true), buyer_id: ref("User", true), seller_id: ref("User", true),
  lock_flags: { type: [{ type: String, match: /^(BLOCKED_BY_BUYER|BLOCKED_BY_SELLER|PARTY_RESTRICTED|LISTING_CLOSED:[A-Z_]+)$/ }], default: [] },
  listing_snapshot: { title: String, price_bdt: Number, thumb_url: String, condition: String },
  two_sided: { type: Boolean, default: false }, last_message_at: { type: Date, default: Date.now },
}, ts);
ChatThreadSchema.index({ listing_id: 1, buyer_id: 1 }, { unique: true });
ChatThreadSchema.index({ buyer_id: 1, last_message_at: -1 });
ChatThreadSchema.index({ seller_id: 1, last_message_at: -1 });
export const ChatThread = model("ChatThread", ChatThreadSchema);

const MessageSchema = new Schema({
  thread_id: ref("ChatThread", true), sender_id: ref("User", true),
  body: { type: String, required: true, minlength: 1, maxlength: 1000, trim: true },
  read_at: { type: Date, default: null },
  expire_at: { type: Date, default: () => new Date(Date.now() + 365 * 864e5) },   // null while held for a case/appeal/legal request
}, createdOnly);
MessageSchema.index({ thread_id: 1, created_at: 1 });
MessageSchema.index({ thread_id: 1, sender_id: 1, read_at: 1 });
MessageSchema.index({ expire_at: 1 }, { expireAfterSeconds: 0 });
export const Message = model("Message", MessageSchema);

export const Block = model("Block", new Schema({ blocker_id: ref("User", true), blocked_id: ref("User", true) }, createdOnly)
  .index({ blocker_id: 1, blocked_id: 1 }, { unique: true }));

// ---------- D7 ----------
const ModerationCaseSchema = new Schema({
  subject_user_id: ref("User", true),
  sub_items: [{ _id: false, target_type: String, target_id: OID, report_count: Number }],
  priority: { type: String, enum: ["HIGH", "MEDIUM", "LOW"], required: true }, priority_rank: { type: Number, enum: [1, 2, 3], required: true },
  status: { type: String, enum: ["OPEN", "IN_REVIEW", "ESCALATED_SUPER_ADMIN", "ACTION_TAKEN", "DISMISSED"], default: "OPEN" },
  is_open: { type: Boolean, default: true }, report_count: { type: Number, default: 1 },
  claimed_by: ref("AdminUser"), claim_expires_at: Date, sla_deadline_at: Date, sla_warned_at: Date,
}, ts);
ModerationCaseSchema.index({ status: 1, priority_rank: 1, created_at: 1 });
ModerationCaseSchema.index({ subject_user_id: 1 }, { unique: true, partialFilterExpression: { is_open: true } });
ModerationCaseSchema.index({ sla_deadline_at: 1 });
export const ModerationCase = model("ModerationCase", ModerationCaseSchema);

export const Report = model("Report", new Schema({
  case_id: ref("ModerationCase", true), reporter_id: ref("User", true), subject_user_id: ref("User", true),
  target_type: { type: String, enum: ["LISTING", "USER", "CHAT"], required: true }, target_id: OID,
  reason_code: { type: String, required: true }, note: { type: String, maxlength: 500 }, bad_faith: { type: Boolean, default: false },
}, createdOnly).index({ case_id: 1 }).index({ reporter_id: 1, target_id: 1, created_at: -1 }));

export const Strike = model("Strike", new Schema({
  user_id: ref("User", true), nid_hash: String, case_id: ref("ModerationCase"), reason_code: String, issued_by_admin_id: ref("AdminUser"), expires_at: { type: Date, required: true },
}, createdOnly).index({ user_id: 1, expires_at: 1 }).index({ nid_hash: 1, expires_at: 1 }));

export const EnforcementProposal = model("EnforcementProposal", new Schema({
  type: { type: String, enum: ["PERMANENT_BAN", "BAN_OVERTURN"], required: true }, target_user_id: ref("User", true), case_id: ref("ModerationCase"),
  proposer_id: ref("AdminUser", true), approver_id: ref("AdminUser"), justification: { type: String, required: true },
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED", "EXPIRED"], default: "PENDING" }, expires_at: { type: Date, required: true },
}, createdOnly).index({ status: 1, expires_at: 1 }));

export const Appeal = model("Appeal", new Schema({
  user_id: ref("User", true), enforcement_type: { type: String, enum: ["SUSPENSION", "PERMANENT_BAN", "LISTING_REMOVAL", "FEE_INVOICE"], required: true },
  enforcement_id: { type: OID, required: true }, issued_by_admin_id: ref("AdminUser"),
  statement: { type: String, required: true, maxlength: 1000 }, evidence_keys: { type: [String], validate: (v: string[]) => v.length <= 3 },
  status: { type: String, enum: ["OPEN", "IN_REVIEW", "APPROVED", "REJECTED"], default: "OPEN" },
  reviewer_admin_id: ref("AdminUser"), decision_note: String, filed_at: { type: Date, default: Date.now }, decided_at: Date,
}).index({ status: 1, enforcement_type: 1, filed_at: 1 }).index({ user_id: 1, enforcement_id: 1 }, { unique: true }));

export const FraudSignal = model("FraudSignal", new Schema({
  type: { type: String, enum: ["BANNED_NID_REREG", "SCAM_KEYWORD", "FEE_EVASION_SUSPECTED", "ADMIN_ANOMALY", "DEVICE_CLUSTER", "POSSIBLE_TAKEOVER", "STOLEN_IMEI_MATCH", "SLOT_DRIFT"], required: true },
  subject_id: OID, score: Number, metadata: Schema.Types.Mixed, resolved: { type: Boolean, default: false },
}, createdOnly).index({ type: 1, resolved: 1, created_at: -1 }).index({ subject_id: 1, created_at: -1 }));

export const LegalRequest = model("LegalRequest", new Schema({
  authority: { type: String, required: true }, case_ref: { type: String, required: true }, target_user_id: ref("User"), scope_fields: [String],
  approvals: [{ _id: false, admin_id: ref("AdminUser"), role: String, approved_at: Date }], legal_signoff_ref: String,
  status: { type: String, enum: ["OPEN", "DISCLOSED", "REJECTED"], default: "OPEN" }, disclosure_receipt: String,
}, createdOnly).index({ status: 1, created_at: -1 }));

// ---------- D8 ----------
const SellerFeeInvoiceSchema = new Schema({
  invoice_number: { type: String, required: true, unique: true },
  seller_id: ref("User", true), listing_id: ref("Listing", true),
  base_bdt: { type: Number, required: true, min: 0 }, vat_bdt: { type: Number, required: true, min: 0 }, total_bdt: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["PENDING", "PAID", "VOIDED", "OVERDUE"], default: "PENDING" },
  is_live: { type: Boolean, default: true },
  sale_source: { type: String, enum: ["SELLER", "BUYER_CONFIRMED"] },
  credit_applied_id: ref("SellerFeeCredit"),
  gateway_provider: { type: String, enum: ["SSLCOMMERZ", "BKASH", "CREDIT", null], default: null }, gateway_tx_id: { type: String, default: null },
  last_reconciled_at: Date, dispute: { status: String, opened_at: Date, until: Date },
  due_at: { type: Date, required: true }, paid_at: { type: Date, default: null },
}, ts);
SellerFeeInvoiceSchema.index({ listing_id: 1 }, { unique: true, partialFilterExpression: { is_live: true } });
SellerFeeInvoiceSchema.index({ seller_id: 1, status: 1, due_at: 1 });
SellerFeeInvoiceSchema.index({ status: 1, last_reconciled_at: 1 });
SellerFeeInvoiceSchema.index({ gateway_tx_id: 1 }, { unique: true, partialFilterExpression: { gateway_tx_id: { $type: "string" } } });
export const SellerFeeInvoice = model("SellerFeeInvoice", SellerFeeInvoiceSchema);

export const SellerFeeCredit = model("SellerFeeCredit", new Schema({
  seller_id: ref("User", true), source_invoice_id: ref("SellerFeeInvoice"), reason: { type: String, enum: ["UNDO_SOLD", "DUPLICATE_PAYMENT"], required: true },
  status: { type: String, enum: ["AVAILABLE", "APPLIED"], default: "AVAILABLE" }, applied_listing_id: ref("Listing"),
}, createdOnly).index({ seller_id: 1, status: 1, created_at: 1 }));

export const SaleConfirmation = model("SaleConfirmation", new Schema({
  listing_id: ref("Listing", true), buyer_id: ref("User", true), seller_id: ref("User", true),
  status: { type: String, enum: ["PROMPTED", "CONFIRMED", "DECLINED", "EXPIRED", "DISPUTED", "VOIDED"], default: "PROMPTED" },
  prompted_at: { type: Date, default: Date.now }, answered_at: Date, dispute_until: Date,
}).index({ listing_id: 1, buyer_id: 1 }, { unique: true })
  .index({ listing_id: 1 }, { unique: true, partialFilterExpression: { status: "CONFIRMED" } })
  .index({ status: 1, prompted_at: 1 }));

// ---------- D9 / D10 ----------
const AuditLogSchema = new Schema({
  timestamp_utc: { type: Date, default: Date.now, immutable: true }, admin_id: { type: OID, ref: "AdminUser", immutable: true }, admin_role: { type: String, immutable: true },
  action_type: { type: String, required: true, immutable: true }, target_type: { type: String, immutable: true }, target_id: { type: Schema.Types.Mixed, immutable: true },
  reason_code: { type: String, immutable: true }, ip_address: { type: String, immutable: true }, metadata: { type: Schema.Types.Mixed, immutable: true },
}, { versionKey: false });
AuditLogSchema.index({ admin_id: 1, timestamp_utc: -1 });
AuditLogSchema.index({ target_id: 1, timestamp_utc: -1 });
// The database role also grants only insert + find on this collection.
export const AuditLog = model("AuditLog", AuditLogSchema);

export const Notification = model("Notification", new Schema({
  user_id: ref("User", true), type: { type: String, required: true }, title: String, body: String, deep_link: String, read_at: { type: Date, default: null },
}, createdOnly).index({ user_id: 1, created_at: -1 }).index({ created_at: 1 }, { expireAfterSeconds: 7776000 }));

export const OutboxEvent = model("OutboxEvent", new Schema({
  event_id: { type: String, required: true, unique: true }, event_type: { type: String, required: true }, payload: Schema.Types.Mixed,
  status: { type: String, enum: ["PENDING", "PROCESSED", "FAILED"], default: "PENDING" }, attempts: { type: Number, default: 0 }, processed_at: { type: Date, default: null },
}, createdOnly).index({ status: 1, created_at: 1 }).index({ processed_at: 1 }, { expireAfterSeconds: 604800 }));
```
> **Mongoose note:** set `autoIndex: false` in production and create indexes through migration scripts. `syncIndexes()` would drop indexes that differ from these definitions, so run it only in development.

---

## 10. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ DEVICES : "has"
    USERS ||--o{ CONSENTS : "signs"
    USERS ||--o{ SESSIONS : "holds"
    USERS ||--o{ KYC_SUBMISSIONS : "submits"
    USERS ||--o{ KYC_ATTEMPTS : "logs"
    USERS ||--o{ NID_DISPUTES : "claims"
    USERS ||--o{ LISTINGS : "sells"
    USERS ||--o{ CHAT_THREADS : "buyer_or_seller"
    USERS ||--o{ MESSAGES : "sends"
    USERS ||--o{ BLOCKS : "blocker_or_blocked"
    USERS ||--o{ REPORTS : "reports"
    USERS ||--o{ MODERATION_CASES : "subject_of"
    USERS ||--o{ STRIKES : "receives"
    USERS ||--o{ APPEALS : "files"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS ||--o{ SELLER_FEE_INVOICES : "billed"
    USERS ||--o{ SELLER_FEE_CREDITS : "holds"
    USERS ||--o{ SALE_CONFIRMATIONS : "buyer_or_seller"
    USERS ||--o{ FRAUD_SIGNALS : "subject"
    USERS ||--o{ LEGAL_REQUESTS : "target"
    USERS ||--o| BANNED_NID_HASHES : "banned_as"

    ADMIN_USERS ||--o{ KYC_SUBMISSIONS : "reviews"
    ADMIN_USERS ||--o{ MODERATION_CASES : "claims"
    ADMIN_USERS ||--o{ ENFORCEMENT_PROPOSALS : "proposes_or_approves"
    ADMIN_USERS ||--o{ APPEALS : "decides"
    ADMIN_USERS ||--o{ AUDIT_LOGS : "records"
    ADMIN_USERS ||--o{ LEGAL_REQUESTS : "approves"
    ADMIN_USERS ||--o{ APP_CONFIG : "updates"

    KYC_SUBMISSIONS ||--o{ KYC_ATTEMPTS : "produces"
    KYC_SUBMISSIONS ||--o| NID_DISPUTES : "supports"

    LISTINGS ||--o{ LISTING_REVISIONS : "versions"
    LISTINGS ||--o{ LISTING_IMEI : "hashes"
    LISTINGS ||--o{ PHOTO_HASHES : "fingerprints"
    LISTINGS ||--o{ CHAT_THREADS : "opens"
    LISTINGS ||--o{ SALE_CONFIRMATIONS : "prompts"
    LISTINGS ||--o{ SELLER_FEE_INVOICES : "generates"
    LOCATIONS ||--o{ LISTINGS : "city_area"

    CHAT_THREADS ||--o{ MESSAGES : "contains"

    MODERATION_CASES ||--o{ REPORTS : "groups"
    MODERATION_CASES ||--o{ STRIKES : "triggers"
    MODERATION_CASES ||--o{ ENFORCEMENT_PROPOSALS : "escalates"
    ENFORCEMENT_PROPOSALS ||--o| BANNED_NID_HASHES : "creates"

    SELLER_FEE_INVOICES ||--o| SELLER_FEE_CREDITS : "credits_on_undo"
    SELLER_FEE_INVOICES ||--o{ APPEALS : "disputed_by"

    USERS {
        ObjectId _id PK
        string phone_number UK
        bool phone_active
        string nid_hash UK
        bool nid_active
        string status
        int active_slot_count
        date last_login_at
    }
    SESSIONS {
        ObjectId _id PK
        ObjectId user_id FK
        string refresh_hash UK
        string family_id
        date revoked_at
        date expires_at
    }
    KYC_SUBMISSIONS {
        ObjectId _id PK
        ObjectId user_id FK
        string submission_type
        string status
        bool is_open
        date retention_purge_at
    }
    LISTINGS {
        ObjectId _id PK
        ObjectId seller_id FK
        string category
        int price_bdt
        string status
        bool slot_held
        date expires_at
    }
    CHAT_THREADS {
        ObjectId _id PK
        ObjectId listing_id FK
        ObjectId buyer_id FK
        ObjectId seller_id FK
        array lock_flags
    }
    MESSAGES {
        ObjectId _id PK
        ObjectId thread_id FK
        ObjectId sender_id FK
        string body
        date expire_at
    }
    MODERATION_CASES {
        ObjectId _id PK
        ObjectId subject_user_id FK
        int priority_rank
        string status
        bool is_open
    }
    REPORTS {
        ObjectId _id PK
        ObjectId case_id FK
        ObjectId reporter_id FK
        string reason_code
    }
    ENFORCEMENT_PROPOSALS {
        ObjectId _id PK
        string type
        ObjectId proposer_id FK
        ObjectId approver_id FK
        date expires_at
    }
    BANNED_NID_HASHES {
        ObjectId _id PK
        string nid_hash UK
        ObjectId original_user_id FK
    }
    SELLER_FEE_INVOICES {
        ObjectId _id PK
        string invoice_number UK
        ObjectId seller_id FK
        ObjectId listing_id FK
        int total_bdt
        string status
        bool is_live
    }
    SALE_CONFIRMATIONS {
        ObjectId _id PK
        ObjectId listing_id FK
        ObjectId buyer_id FK
        string status
    }
    AUDIT_LOGS {
        ObjectId _id PK
        ObjectId admin_id FK
        string action_type
        date timestamp_utc
    }
    OUTBOX_EVENTS {
        ObjectId _id PK
        string event_id UK
        string status
    }
```

(`OUTBOX_EVENTS`, `NOTIFICATIONS` and `AUDIT_LOGS` are written by every transactional service and are shown without per-service links to keep the diagram readable.)

---

## 11. Operational Rules

### 11.1 Retention and purge map
| Data | Retention | Mechanism |
| :--- | :--- | :--- |
| NID back + live-challenge video (approved) | 30 days after approval | `kyc-retention-purge-cron` on `retention_purge_at` |
| NID back + video (rejected / abandoned) | 7 days | `failed-kyc-purge` |
| Typed and admin-confirmed NID/name/DOB fields | Nulled when the submission's files are purged (`fields_purged_at`) | `kyc-field-purge` |
| Evidence pack (NID front + one still frame) | Until account deletion (immediately unless a case/appeal/dispute is open) or 90 days after the ban appeal window closes | `kyc-field-purge` on `evidence_pack.retained_until` |
| `users.nid_ref_encrypted` | While the account exists; nulled on deletion | Transaction T13 |
| `banned_nid_hashes` | Permanent (hash only) | Four-eyes overturn only |
| `strikes` | 12 months (kept after account deletion, keyed to `nid_hash`) | `expires_at` |
| `messages` | 12 months after creation/last activity; held while a case, appeal or legal request is open (`expire_at = null`), then restored to +90 days | TTL index + `message-hold-sync` |
| `notifications` | 90 days | TTL index |
| `outbox_events` | 7 days after processing | TTL index |
| `sessions` | Until `expires_at` | TTL index |
| `audit_logs` | Per legal policy; never edited or deleted by the application | `insert` + `find` DB role |

### 11.2 Scheduled database jobs
| Job | Effect on the database |
| :--- | :--- |
| `listing-expiry-cron` | `ACTIVE` to `EXPIRED` via `transition()` (releases slot, adds `LISTING_CLOSED:EXPIRED`, creates sale prompts for two-sided chats) |
| `suspension-expiry-cron` | Transaction T9 reinstatement |
| `fee-overdue-cron` | `PENDING` to `OVERDUE` past `due_at` |
| `gateway-reconcile-cron` | Re-checks open invoices with the gateway; applies T12 |
| `slot-reconcile-cron` | Aggregation 6.4; fixes counters and logs `SLOT_DRIFT` |
| `sla-watchdog-cron` | Sets `sla_warned_at`, escalates cases and KYC submissions |
| `ban-proposal-expiry` | `PENDING` proposals past `expires_at` to `EXPIRED` |
| `buyer-sale-prompt` | Expires `PROMPTED` rows after 7 days; sends `N-25` |

### 11.3 Seed data and launch checks
- Seed `locations` and `app_config` (`vat_percent`, `max_active_slots`, `listing_ttl_days`, caps, `invoice_seq`). **`flat_fee_bdt` is deliberately left unset**; the API refuses `Mark as Sold` and buyer confirmations until an admin sets it (`CONFIG_CHANGED` is audited).
- Create at least two `SUPER_ADMIN` accounts before launch (four-eyes needs two).
- Confirm every index above builds on the target Atlas version before go-live (they use only equality, `$type` and boolean partial filters).

### 11.4 Redis keys (cache only, not authoritative)
`user_status:{id}`, `revoked_jwt:{jti}`, `listing_blocked:{id}`, `otp:{phone}`, `ratelimit:*`, `idem:{key}`, BullMQ queues. If Redis is empty, the API reads `users.status` and `sessions.revoked_at` from MongoDB and repopulates.
