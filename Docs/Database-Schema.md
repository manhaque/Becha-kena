# Database Schema Design: Becha-Kena

> **Source:** Copied from Section 2 of [database.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/database.md)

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
