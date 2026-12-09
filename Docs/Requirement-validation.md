# Requirement Validation Report: Becha-Kena

> **Source Validated:** [PRD.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/PRD.md)  
> **Validation Dimensions:** Missing Flow, Edge Case, Error Handling, Security, Validation, Permission, Notification, Exception  
> **Severity Legend:** `Critical` (blocks launch / security or data-integrity risk) · `High` (breaks core flow or creates major UX/ops gap) · `Medium` (causes friction or ambiguity in build) · `Low` (minor polish or clarification)

---

## Executive Summary

| Category | Findings Count | Critical | High | Medium | Low |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 1. Missing Flow | 7 | 1 | 4 | 2 | 0 |
| 2. Edge Case | 8 | 2 | 4 | 2 | 0 |
| 3. Error Handling | 6 | 1 | 3 | 2 | 0 |
| 4. Security | 7 | 4 | 3 | 0 | 0 |
| 5. Validation | 7 | 1 | 4 | 2 | 0 |
| 6. Permission | 6 | 1 | 3 | 2 | 0 |
| 7. Notification | 6 | 0 | 3 | 2 | 1 |
| 8. Exception | 6 | 2 | 3 | 1 | 0 |
| **Total** | **53** | **12** | **27** | **13** | **1** |

---

## 1. Missing Flow

| ID | Severity | PRD Reference | Finding | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **MF-01** | `High` | Section 4 (L84), Flow B.4 (L347) | **Settings & Unblock User Flow Missing:** Flow B.4 tells users `"You blocked this user. Unblock in Settings."`, and Section 4 grants `"Block / Unblock"`, but there is no Settings screen or Unblock flow in Section 6. | Add Flow **A.5 Account Settings & Blocked Users** (view blocked list, unblock user, update chat thread state if mutual block does not exist). |
| **MF-02** | `Critical` | Section 10 (L624–626), Section 11 (L638) | **Account Deletion & Data Erasure Flow Missing:** Platform collects highly sensitive NID + live selfie biometrics, yet provides no self-service Logout or Account Deletion / Data Erasure flow. | Add Flow **A.6 Logout & Account Deletion**: confirm deletion, close active ads/chats, revoke sessions, purge personal PII/NID images per retention policy, and retain `nid_hash` *only* if account is `BANNED`. |
| **MF-03** | `High` | Section 11 (L638) | **Phone Number Change / Re-Binding Flow Missing:** If a `VERIFIED` user loses or changes their Bangladeshi SIM, they cannot sign up with a new SIM because Flow A.3 blocks duplicate NIDs. | Add **Change Phone Number** flow inside Settings (verify current session + new phone OTP, or support-assisted live selfie re-check if old SIM is lost). |
| **MF-04** | `High` | Section 5.1 (L107), Flow D.5 (L507) | **Automated Suspension Expiry Flow Missing:** Flow D.5 sets `suspended_until`, and Section 5.1 states `SUSPENDED` returns to `VERIFIED` on expiry, but no scheduled job or reinstatement flow is specified. | Add scheduled job spec: on `now >= suspended_until`, set `User.status = VERIFIED`, restore non-expired `HIDDEN_SUSPENSION` listings to `ACTIVE` (expired ones to `EXPIRED`), unlock moderated chats, and send reinstatement notification. |
| **MF-05** | `High` | Section 5.2 (L132), Flow D.6 (L525) | **Listing-Removal Appeal Flow Missing:** Section 5.2 says `REMOVED_BY_ADMIN` can return to `ACTIVE (if appeal upheld)`, but Flow D.6 only lets `SUSPENDED` or `BANNED` users submit appeals. | Either extend Flow D.6 to support listing-removal appeals (1 appeal per removed listing) or remove `(if appeal upheld)` from `REMOVED_BY_ADMIN` in Section 5.2. |
| **MF-06** | `Medium` | Section 5.2 (L126), Flow C.1 (L387) | **Recovery Flow for `REJECTED` Listings Missing:** Automated checks can set a listing to `REJECTED`, but no flow defines whether the seller can edit and resubmit it or must delete/recreate it. | Add `REJECTED` status row in Section 5.2 and specify whether Seller can tap **Edit & Resubmit** (re-entering `PENDING_CHECK`) with a max retry count (e.g., 2 retries). |
| **MF-07** | `Medium` | Section 4 (L94), Flow D.1 (L433) | **Admin Provisioning & 2FA Reset Flow Missing `[Proposed]`:** Super Admin can manage admin roles and all admins require TOTP 2FA, but there is no onboarding, deactivation, or lost-2FA-device recovery flow. | Add Flow **D.9 Admin Lifecycle Management**: Super Admin invite/deactivate admin, revoke admin sessions immediately on deactivation, and dual-approval or break-glass 2FA reset. |

---

## 2. Edge Case

| ID | Severity | PRD Reference | Finding | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **EC-01** | `Critical` | Flow A.1 (L174), Flow D.5 (L517) | **Recycled Telecom SIM Numbers Colliding with Phone Bans:** In Bangladesh, telecom carriers recycle inactive SIM numbers. Blocking login permanently by phone number (A.1) will lock out an innocent new SIM owner. | Enforce permanent bans primarily on `nid_hash`. Allow recycled numbers to register after phone-ban cooldown or via Support Admin reset once the new owner proves a clean, unbanned NID. |
| **EC-02** | `Critical` | Flow A.1 (L174), Flow D.6 (L525) | **Banned User Login Contradiction:** Flow A.1 says *"do not issue active session"* for `BANNED` phones, while Flow D.6 says *"BANNED user logs in (restricted view) and taps Submit Appeal."* | Explicitly issue a **restricted appeal-only session token** scoped strictly to `GET /account/status` and `POST /appeals` (all marketplace/chat APIs return `403`). |
| **EC-03** | `High` | Flow C.2 (L404), Flow B.3 (L326) | **Listing Closed Mid-Chat Race Condition:** Buyer taps Send at the exact millisecond Seller marks `SOLD`, deletes the ad, or Admin removes it. | Enforce server-side check on `POST /messages` verifying `Listing.status == ACTIVE` and `ChatThread.status == ACTIVE`; reject with `409 LISTING_CLOSED` and push real-time read-only state to client. |
| **EC-04** | `High` | Flow D.2 (L448), Flow D.4 (L490) | **Concurrent Admin Queue Claim Race:** Two Support Admins click **Claim Next** on the same KYC record or Report at the same time. | Require atomic DB locking (`SELECT ... FOR UPDATE SKIP LOCKED` or optimistic version lock) when setting `claimed_by` and `claim_expires_at`. |
| **EC-05** | `High` | Flow C.2 (L407), Flow D.5 (L508) | **Suspension Expiry Overlapping 30-Day Listing TTL:** If a listing's 30-day `expires_at` passes while hidden under `HIDDEN_SUSPENSION`, blind reinstatement would reactivate an expired ad. | On suspension lift/overturn, restore `HIDDEN_SUSPENSION` -> `ACTIVE` *only* where `expires_at > now`; otherwise set to `EXPIRED`. |
| **EC-06** | `High` | Section 5.4 (L150), Flow B.4 (L346) | **Mutual Block / Single Unblock Bug:** If Buyer blocks Seller *and* Seller blocks Buyer, and Buyer later unblocks Seller, `ChatThread` must remain `BLOCKED`. | Store directed block records (`blocker_id`, `blocked_id`). Transition `ChatThread` back to `ACTIVE` only when *zero* active block records exist between the pair (and listing is `ACTIVE`). |
| **EC-07** | `Medium` | Flow A.3 (L222, L257) | **Bangla-Only Old Paper NIDs vs. Smart Cards:** Old 13/17-digit laminated Bangladeshi NIDs often contain Bangla-only fields and faded photos, causing higher OCR/face-match failures than 10-digit Smart Cards. | Support Bangla + English OCR extraction, normalize Bangla numerals (`০-৯` -> `0-9`), and route faded paper NIDs cleanly to `KYC_PENDING_MANUAL`. |
| **EC-08** | `Medium` | Flow C.2 (L403), Flow B.4 (L349) | **Listing Visibility During Edit Re-Check & Multi-User Report Grouping:** (1) When an `ACTIVE` ad is edited and re-enters `PENDING_CHECK`/`FLAGGED_REVIEW`, it is unclear if the prior version stays live or hides. (2) If 10 different users report the same listing, 10 duplicate admin tickets would flood D.4. | (1) Hide edited ad during `PENDING_CHECK` (takes seconds); if `FLAGGED_REVIEW`, keep hidden until approved. (2) Group reports by `target_id` into a single Moderation Case while preserving individual reporter IDs for outcome notifications. |

---

## 3. Error Handling

| ID | Severity | PRD Reference | Finding | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **EH-01** | `High` | Flow A.1 (L165, L176) | **SMS Gateway Failure / Delay Unhandled:** Flow A.1 handles client network loss, but not SMS vendor downtime or carrier delivery delays (>3 min). | Add primary + fallback Bangladesh SMS provider failover; if SMS dispatch fails server-side, do **not** consume the user's OTP rate limit and display `"Unable to send SMS right now. Please try again in a minute."` |
| **EH-02** | `High` | Flow A.3 (L217) | **Camera Permission Denied / Unavailable Hardware:** Flow A.3 states camera permission is required, but has no error UI if permission is permanently denied or device lacks a working camera. | Show dedicated screen: `"Camera access is required to scan your NID and take a live selfie"` with an **Open Device Settings** CTA; block gallery upload to preserve liveness integrity. |
| **EH-03** | `Critical` | Flow C.1 (L369–373) | **Automated Check Service Timeout (`PENDING_CHECK` Stuck Listing):** If the image-safety or keyword scanner fails or times out, listings could remain stuck in `PENDING_CHECK` indefinitely. | Define timeout SLA (e.g., 15 seconds): auto-retry up to 2 times; if still failing, fail-safe route to `FLAGGED_REVIEW` with trigger `"Automated check unavailable"` and notify seller `"Your ad is under review."` |
| **EH-04** | `Medium` | Flow C.1 (L362, L396) | **Partial Photo Upload Failure:** Uploading 2–6 photos (up to 5MB each) over 3G/4G frequently fails mid-batch. No per-photo retry spec exists. | Upload images individually with per-thumbnail progress indicators; allow retrying only failed images without re-uploading succeeded ones or losing form text. |
| **EH-05** | `Medium` | Flow B.3 (L326–327) | **WebSocket Reconnect & State Desync:** Chat handles send failure, but not silent WebSocket drops where incoming messages or listing `SOLD`/`REMOVED` banners are missed. | On WebSocket reconnect or app foregrounding, call sync endpoint (`GET /chats/:id/sync?since=last_msg_id`) to fetch missed messages and refresh `ChatThread.status` and `Listing.status`. |
| **EH-06** | `High` | Flow D.2 (L456), Flow D.4 (L490) | **Stale Admin Claim Conflict:** If an admin submits a decision after their 15-minute claim lock expired and another admin already resolved the item, no conflict behavior is defined. | Return `409 CLAIM_EXPIRED_OR_RESOLVED` and show `"This case was already closed or reassigned. Returning to queue."` without overwriting the newer decision. |

---

## 4. Security

| ID | Severity | PRD Reference | Finding | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **SEC-01** | `Critical` | Section 10 (L625), Flow A.3 (L227) | **Salted Hash Lookup Contradiction:** Section 10 specifies a *"salted cryptographic hash (`nid_hash`)"* for duplicate/banned checks. Per-user random salts prevent direct database lookup! | Specify **keyed HMAC-SHA256** (`HMAC(server_pepper, normalized_nid)`) where `server_pepper` is stored in KMS/HSM. Support key-version tagging for future rotation. |
| **SEC-02** | `Critical` | Flow A.1 (L165) | **OTP SMS Pumping / Financial Abuse:** Rate limit is only `"3 OTPs per 10 minutes"` per phone number—attackers can still spray thousands of random `+880` numbers to drain SMS budget. | Add multi-layer rate limiting: per-phone (3/10m, 6/day), per-IP (10/10m), per-device fingerprint, and CAPTCHA/app-attestation (Play Integrity / DeviceCheck) when suspicious burst detected. |
| **SEC-03** | `Critical` | Flow D.5 (L510, L520) | **Stateless JWT Revocation Gap:** Suspending or banning a user says `"Revokes active sessions/tokens."` Standard stateless JWTs stay valid until expiry, letting a banned scammer keep messaging. | Use short-lived access tokens (5–10 min), revoke refresh tokens immediately, **and** check a fast Redis `revoked_users` / `user_status` cache on all write endpoints and WebSocket message handlers (force-disconnect open sockets immediately). |
| **SEC-04** | `Critical` | Flow C.1 (L362), Flow B.3 (L317) | **EXIF GPS Leakage & Chat XSS/Phishing Risk:** Smartphone photos contain EXIF GPS coordinates (exposing home sellers' exact addresses). Chat messages lack explicit HTML/XSS sanitization and URL-handling rules. | Strip all EXIF metadata server-side on every uploaded image (listings & appeals). Render chat as plain text only (no HTML), disable auto-clickable links or warn on external URLs. |
| **SEC-05** | `High` | Flow A.3 (L264) | **Local Device Storage of NID Photos (30-Min Draft):** Saving raw NID photos locally for 30 minutes risks exposure on shared devices or gallery indexing. | Store draft captures strictly in encrypted app-private sandbox storage (excluded from OS media gallery/cloud backup) and auto-wipe on submit, cancel, logout, or 30-min TTL expiry. |
| **SEC-06** | `High` | Flow C.2, Flow B.3, Flow D.2 | **Missing Explicit IDOR / Authorization Checks:** PRD does not explicitly mandate server-side ownership checks on listing mutations, chat reads, or report attachments. | Require server-side ownership/participant verification on all user endpoints (`listing.seller_id == auth.user_id`, `auth.user_id IN chat.participants`) and scoped pre-signed short-lived URLs (60s TTL) for Admin KYC image viewing. |
| **SEC-07** | `High` | Flow D.1 (L431–441) | **Admin Portal Hardening Gaps:** IP allowlist/VPN is marked `"(if configured)"` and lacks explicit CSRF, brute-force IP blocking, and session-fixation protections. | Enforce HTTPS/HSTS, SameSite/HttpOnly secure cookies + CSRF tokens (for web portal), mandatory IP allowlist/VPN in production, and automatic audit alert on any admin login from a new IP/device. |

---

## 5. Validation

| ID | Severity | PRD Reference | Finding | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **VAL-01** | `High` | Section 5.2 (L121–134) | **Undefined `REJECTED` Listing Status:** `PENDING_CHECK` lists `REJECTED` as a valid next state, but `REJECTED` has no row in Section 5.2 defining visibility or next states. | Add `REJECTED` row to Section 5.2 (`Visible in Search: No`, `Next Possible Statuses: PENDING_CHECK (via Edit), DELETED_BY_SELLER`). |
| **VAL-02** | `High` | Flow C.1 (L364) | **Category-Specific Field Mismatch for "Electronics":** Form requires `"Brand, Model, Storage/RAM (for Phones/Laptops)"`, leaving the third category (**Electronics**—e.g., cameras, headphones, monitors, gaming consoles) with undefined required fields. | Define explicit per-category schemas: **Smartphones** (Brand, Model, Storage, RAM, Condition, Box/Charger), **Laptops** (Brand, Model, Processor, RAM, Storage, Screen Size, Condition), **Electronics** (Sub-type, Brand, Model, Condition). |
| **VAL-03** | `High` | Flow C.1 (L365), Section 12 (L651) | **Missing Price Bounds & Active Listing Cap:** Price only validates `integer > 0` (allows `1 BDT` spam or `999,999,999 BDT`). No max active listings per `VERIFIED` user to prevent disguised commercial resellers. | Enforce realistic price range (e.g., `100 BDT` to `50,00,000 BDT`) and cap active listings per user (e.g., max `5 ACTIVE` listings at once). |
| **VAL-04** | `High` | Flow A.3 (L225, L257) | **Incomplete NID & DOB Validation:** Checks `10/13/17` digits and `DOB >= 18`, but lacks numeric-only check, Bangla digit normalization, future-date rejection, and timezone rule for 18th birthday. | Normalize `০-৯` to `0-9`, strip spaces/hyphens, enforce regex `^(\d{10}|\d{13}|\d{17})$`, validate `18 <= age <= 120` evaluated in `Asia/Dhaka` (`UTC+6`). |
| **VAL-05** | `Critical` | Flow C.1 (L362) | **Client-Side-Only Photo Validation Risk:** Flow C.1 states `"Rules enforced client-side"` for image format/size/resolution—attackers can bypass client checks via direct API calls. | Enforce **server-side** magic-byte MIME inspection (`JPEG/PNG/WebP`), file size (`<= 5MB`), resolution (`>= 600x600px`), count (`2–6`), and re-encoding/compression. |
| **VAL-06** | `Medium` | Flow B.3 (L318), Flow B.1 (L286–295) | **Chat Message & Search Input Validation Missing:** No max length or empty-text rejection for chat messages; no max keyword length or negative-price rejection for search filters. | Enforce chat message length `1–1000` trimmed chars (reject whitespace-only), search keyword max `100` chars, and `min_price >= 0`, `max_price >= min_price`. |
| **VAL-07** | `Medium` | Flow D.6 (L525) | **Appeal Optional Evidence Unvalidated:** Flow D.6 allows `"optional evidence"` on appeals, with zero limits on file type, file size, or count. | Restrict appeal evidence to max `3` files, `JPEG/PNG/PDF`, `<= 5MB` each, scanned for malware and EXIF-stripped. |

---

## 6. Permission

| ID | Severity | PRD Reference | Finding | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **PRM-01** | `Critical` | Section 4 (L91), Flow D.6 (L526) | **No Segregation of Duties on Appeals:** A Support Admin could review and reject an appeal against a temporary suspension that *they themselves issued*. | Enforce server-side rule: `appeal.reviewer_admin_id != enforcement.issued_by_admin_id` (and route escalated/disputed suspension appeals to Super Admin). |
| **PRM-02** | `High` | Section 5.1 (L107), Flow D.5 (L510) | **Suspended Account Session Permission Ambiguity:** Section 5.1 says `SUSPENDED` allows read-only browsing and Appeal submission, while Flow D.5 revokes sessions without defining post-relogin scope. | Explicitly document `SUSPENDED` permission scope after re-login: allowed (`Browse`, `View Own Hidden Ads`, `Submit/View Appeal`); denied (`Post/Edit/Renew Ad`, `Send Chat`, `Report`). |
| **PRM-03** | `High` | Section 4 (L88), Flow D.4 (L485–488) | **Priority Terminology Mismatch:** Section 4 gives Support Admin `"Yes (Standard/High)"`, while Flow D.4 defines tiers as `LOW / MEDIUM / HIGH`. | Align Section 4 to `"Yes (LOW / MEDIUM / HIGH)"` and clarify Super Admin handles `"All priorities + Escalated Ban Reviews"`. |
| **PRM-04** | `High` | Flow D.2 (L448), Flow D.4 (L491), Section 10 (L628) | **Support Admin Access to Verified Users' Raw NID Images:** Flow D.2 allows Support Admins to view NID photos for `KYC_PENDING_MANUAL`, but does not explicitly forbid viewing raw NID images of already-`VERIFIED` users during Report Handling (D.4). | Restrict Support Admin raw NID image access **strictly** to `KYC_PENDING_MANUAL` records; during Report Handling (D.4), show only verification status/date (Super Admin only for fraud-appeal NID inspection, with mandatory `KYC_RECORD_VIEWED` audit log). |
| **PRM-05** | `Medium` | Section 4 (L87), Flow D.3 (L476–478) | **Admin Listing Edit Boundary Unstated:** Section 4 says `"Moderate / Remove Listings"`, without explicitly stating admins cannot edit seller listing text/prices. | State explicitly that Admins have **Approve / Remove** permissions only—never edit user-authored listing content or chat messages. |
| **PRM-06** | `Medium` | Section 4 (L83) | **`UNVERIFIED` User Report Restriction:** `UNVERIFIED` users browsing public listings cannot report obvious scams/stolen items. | Confirm whether `VERIFIED`-only reporting is intentional anti-spam policy; if kept, disable/hide Report button for `UNVERIFIED` users with tooltip `"Verify your identity to report listings."` |

---

## 7. Notification

| ID | Severity | PRD Reference | Finding | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **NTF-01** | `High` | Section 8 (L592–608), Flow D.3 (L477), Flow C.1 (L387) | **Missing Listing Moderation & Rejection Notifications:** Flow D.3 mentions notifying seller on listing approval (`FLAGGED_REVIEW` -> `ACTIVE`), and Flow C.1 rejects ads, but neither has an entry in Section 8. | Add **N-15** (`FLAGGED_REVIEW` Approved -> Seller: Push + In-App) and **N-16** (Listing `REJECTED` by Auto-Check -> Seller: In-App + Push with reason). |
| **NTF-02** | `High` | Section 8 (L592–608), Flow D.4 (L494), Flow D.5 (L507) | **Missing Warning/Strike & Suspension-Expiry Notifications:** Flow D.4 issues warnings/strikes, and Flow D.5 suspensions auto-expire, yet neither has a notification entry in Section 8. | Add **N-17** (Policy Warning / Strike Issued -> User: Push + In-App with reason & strike count) and **N-18** (Suspension Expired / Account Reinstated -> User: Push + SMS). |
| **NTF-03** | `High` | Section 8 (L602), Flow C.2 (L405–407), Flow B.3 (L329) | **Incomplete Mid-Chat Closure & Admin Lockout Alerts:** N-09 only covers Sold/Removed mid-chat (omits `EXPIRED`, `DELETED_BY_SELLER`, and `LOCKED_MODERATION` when the counterparty is suspended/banned). Flow D.1 `ADMIN_LOGIN_LOCKED` alert to Super Admin is also missing from Section 8. | Expand **N-09** to cover all thread-lock reasons (`SOLD`, `EXPIRED`, `DELETED`, `REMOVED`, `ACCOUNT_RESTRICTED`) and add **N-19** (`ADMIN_LOGIN_LOCKED` -> Super Admin: Email/Slack). |
| **NTF-04** | `Medium` | Section 8 (L601) | **Chat Push Spam & Active-Screen Suppression:** N-08 triggers a push for every chat message without suppression rules when the user is already viewing that chat thread or receiving rapid bursts. | Suppress push when recipient has the active thread open; collapse/group rapid unread messages per thread on mobile push. |
| **NTF-05** | `Medium` | Section 8 (L592–608) | **No In-App Notification Center & Push-Disabled Fallback:** Users who deny OS push permissions will miss N-06 (Expiry), N-07 (Removed), N-08 (Chat), and N-10 (Report Resolved) unless persisted in-app. | Require a persistent **In-App Notifications Inbox** storing all non-OTP notifications (90-day history) with unread badges. |
| **NTF-06** | `Low` | Section 8 (L594–607), Section 11 (L639) | **SMS Length & Bangla Unicode Cost Unaddressed:** SMS notifications (N-01, N-02, N-03, N-11, N-12, N-13) do not specify character-budget limits (Bangla Unicode SMS is 70 chars/segment vs. 160 for English GSM-7). | Keep transactional SMS templates concise (1 segment in English / <=2 segments in Bangla) and respect user's language setting. |

---

## 8. Exception

| ID | Severity | PRD Reference | Finding | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **EXC-01** | `Critical` | Flow D.5 (L515–520), Flow C.2 (L404) | **Non-Atomic Multi-Entity State Mutations:** Permanent NID Ban mutates 5 stores (`User`, `banned_nid_hashes`, `Listings`, `ChatThreads`, `Sessions`). A mid-operation crash leaves partial state (e.g., user banned but ads still `ACTIVE`). | Wrap relational DB writes in a single **ACID transaction** and use a transactional **Outbox Pattern** for async side effects (session revocation, WebSocket disconnect, SMS/Push dispatch). |
| **EXC-02** | `Critical` | Flow A.3 (L226, L263) | **External KYC / EC API Partial Failure & Transliteration Mismatch:** Does not handle (1) HTTP timeout *after* external KYC billed the call, or (2) EC API returning name spelling mismatch between Bangla/English transliteration. | Pass idempotency keys on KYC calls; treat name-transliteration fuzzy mismatches (where NID# + DOB + Face Match pass) as `KYC_PENDING_MANUAL` rather than hard rejection. |
| **EXC-03** | `High` | Flow A.1, B.4, C.1, D.5 | **Double-Tap / Duplicate Request Exceptions:** No idempotency protection if a user or admin double-taps **Publish Ad**, **Submit Report**, **Send OTP**, or **Issue Ban** on a slow connection. | Disable submit buttons on tap + enforce server-side `Idempotency-Key` headers (TTL 5 min) on all state-mutating POST endpoints. |
| **EXC-04** | `High` | Flow C.1 (L362), Flow A.3 (L220) | **Orphaned Media & Corrupt File Processing Exceptions:** If image upload to object storage succeeds but DB commit fails, files leak indefinitely. Corrupt/malformed image headers could crash server-side resizing/EXIF-stripping workers. | Tag newly uploaded files as `temp` with a 24h auto-purge lifecycle policy until linked to a committed record; isolate image decoding in sandboxed workers with graceful `"Unsupported or corrupted image"` error response. |
| **EXC-05** | `High` | Flow D.2 (L447), Flow D.4 (L486) | **Admin Queue Starvation / SLA Breach Exception:** No automated escalation if a `HIGH` report approaches its 2h SLA (or Manual KYC approaches 24h) unclaimed or repeatedly released. | Add SLA watchdog job: trigger alert at **75% of SLA** (e.g., 90 min for `HIGH` reports, 18h for KYC) and auto-escalate to Super Admin / on-call channel at **100% SLA breach**. |
| **EXC-06** | `Medium` | Flow A.3 (L225), Flow C.2 (L407), Flow D.5 (L507) | **Timezone & Clock-Skew Exceptions:** Expiry timestamps (3m OTP, 30d listing, 7/14/30d suspension) and 18+ DOB checks do not specify timezone authority. | Store and evaluate all system timestamps in **UTC**; apply `Asia/Dhaka` (`UTC+6`) strictly for user-facing dates and legal 18th-birthday calendar boundaries. |
