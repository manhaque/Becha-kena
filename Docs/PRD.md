# Product Requirements Document (PRD): Becha-Kena

> **Scope Marker:** Items marked **`[Proposed, not in PRD]`** are operational extensions (such as admin review queues, priority-tiered reporting, suspensions/bans, appeals, and audit logs) proposed alongside the core product requirements for product owner confirmation.
>
> **Revision Note:** Updated to resolve all 53 findings from [Requirement-validation.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/Requirement-validation.md) across Missing Flows, Edge Cases, Error Handling, Security, Validation, Permissions, Notifications, and Exceptions.
>
> **Revision 2 (Critique Fixes):** Adds recycled-SIM/new-device step-up (A.7), NID identity-theft dispute (A.8), law-enforcement disclosure (D.10), admin four-eyes controls, strike ladder, IMEI + cross-seller photo matching, listing-edit integrity, derived chat lock flags, consent records, compliance gates, and defined outcomes for previously ambiguous branches. Items needing owner confirmation are in Section 11.
>
> **Revision 3 (Owner Decisions):** Biometric/NID data is stored on Google Cloud; NID verification integrates **directly with Porichoy** (no third-party e-KYC vendor); KYC cost is funded from commission; four-eyes staffing (>= 2 Super Admins, on-call for `HIGH` SLA), the strike ladder, and the 90-day appeal window are confirmed.
>
> **Revision 4 (Manual KYC):** To avoid per-call API costs, **all identity verification is manual**. There is no Porichoy/EC integration and no third-party e-KYC vendor in the MVP; no automated face match, liveness scoring or auto-approval exists. Support Admins review every submission (A.3, D.2). The verification path is the same on Android, iOS and web. Porichoy or a vendor can be added later behind the same review interface.
>
> **Revision 5 (Monetization Finalized):** KYC reviewer labor and storage costs are funded via a **flat fee per sold ad** billed to the seller when a listing is marked `SOLD` (settled via local BD gateway such as SSLCommerz/bKash Merchant). Buyer-to-seller item payments and escrow remain strictly out of scope.
>
> **Revision 6 (Consistency & Hardening):** Slot accounting now includes `HIDDEN_SUSPENSION` with an atomic hold flag and a daily reconciliation job; OTP SMS is sent synchronously; a minimal **evidence pack** (NID front + one still frame) is retained for disputes and ban appeals; chat messages expire after 12 months (with holds); a **buyer-confirmed sale prompt** closes the fee-evasion gap; the flat fee is read from configuration and launch is blocked until it is set; fee invoices carry sequential numbers and a VAT line (rates to be confirmed with an accountant).

---

## 1. Project Overview

**Becha-Kena** is a verified-only peer-to-peer (P2P) classifieds platform for Bangladesh, built to eliminate anonymity and fraud in secondhand buying and selling.

### Problem Statement
Existing classifieds platforms and Facebook groups (e.g., Bikroy, Facebook Marketplace/groups) allow anyone with a disposable phone number or fake profile to post listings and message users. This anonymity enables:
- Advance-payment scams and fake listings
- Sale of stolen goods
- Buyer no-shows and time-wasters

### Solution & Key Differentiator
Becha-Kena acts as a **verified-only network** where **both buyers and sellers** must complete a quick National ID (NID) + live selfie verification before posting an ad or messaging a seller. By tying every account to a real, verified identity, scams become traceable and bad actors are deterred before they can join.

### Initial Launch Focus
- **Geography:** Bangladesh (starting with major urban hubs and city/area-level filtering).
- **Initial Categories:** High-scam electronics — **Smartphones, Laptops, and Electronics**.

---

## 2. Target Users

### Primary Users
1. **Everyday Bangladeshi Buyers (Tech & Electronics Seekers)**
   - **Profile:** Students, young professionals, and general consumers looking for fair P2P prices on used smartphones, laptops, and electronics.
   - **Pain Points:** Fear of losing advance payments, receiving defective/stolen devices, or dealing with fake profiles.
   - **Goals:** Browse legitimate listings nearby, chat with real people, and meet or arrange delivery with confidence.

2. **Everyday Bangladeshi Sellers (Individual Owners)**
   - **Profile:** Individuals upgrading their personal phones, laptops, or gadgets who want fair market value without middlemen.
   - **Pain Points:** Flooded with lowballers, spam messages, fake buyer profiles, and no-shows at meetups.
   - **Goals:** List items quickly, attract serious verified buyers, and complete safe transactions.

### Internal Operations Users `[Proposed, not in PRD]`
3. **Support Admin:** Handles L1 moderation — manual KYC verification review, listing moderation (approve/remove only), `LOW`/`MEDIUM`/`HIGH` priority reports, temporary suspensions, and L1 appeals (with segregation of duties).
4. **Super Admin:** Full operational authority — approves/executes permanent NID-level bans, handles escalated reports and ban/disputed appeals, views all audit logs, and manages admin lifecycle & 2FA resets.

### Explicitly Excluded Users (MVP)
- **Anonymous / Unverified Guests:** Users unwilling to complete NID + live selfie verification cannot post ads, message sellers, or submit reports.

---

## 3. Core Features

### 3.1 Identity Verification (NID + Live Selfie)
- **Mandatory Gate:** Required for both buyers and sellers before posting a listing or initiating a chat.
- **Verification Flow:** Capture NID (front/back) + record a short live-challenge video; a Support Admin manually checks the card and matches the face to the NID photo (no automated verification in MVP).
- **Verified Identity Badge:** Displayed prominently on user profiles, listings, and chat headers so both parties know they are dealing with a verified person.
- **One-Person-One-Account Enforcement:** Prevents banned scammers from re-registering with disposable phone numbers using KMS-keyed HMAC-SHA256 NID lookup.

### 3.2 Classifieds Listings & Discovery
- **Category-Focused Posting:** Structured listing forms tailored to Smartphones, Laptops, and Electronics (capped at max 5 `ACTIVE` ads per verified user to deter disguised commercial resellers).
- **Location Filtering:** Filter listings by **City and Area** to support convenient local meetups.
- **Search & Browse:** Familiar classifieds feed with category, price, condition, and area filters.

### 3.3 Verified-Only Direct Chat
- **In-App Messaging:** Direct 1-on-1 text chat between verified buyers and verified sellers with real-time WebSocket delivery and reconnect sync.
- **Trust Context:** Chat screen displays the other party's verified badge, account standing, and persistent anti-advance-payment safety banner.
- **Pre-Chat Verification Prompt:** Unverified users tapping "Message Seller" are routed directly into the NID + selfie verification flow.

### 3.4 Accountability, Account Controls & Trust
- **Report & Block:** Verified users can report suspicious listings, scam attempts, or no-shows, and silently block/unblock other users via Settings.
- **Account Self-Service:** Verified profile view, phone number change/SIM re-binding, blocked users management, logout, and self-service account deletion/data erasure.
- **Account Suspension / Ban:** Confirmed bad actors are temporarily suspended or permanently banned at the NID level, preventing re-entry.

---

## 4. Role & Permission Matrix

| Capability / Action | Unauthenticated Visitor | Unverified User | Verified User (Buyer & Seller) | Suspended User `[Proposed]` | Banned User `[Proposed]` | Support Admin `[Proposed]` | Super Admin `[Proposed]` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Browse & search `ACTIVE` listings | Yes (Read-only) | Yes (Read-only) | Yes | Yes (Read-only) | No | Yes (Moderation view) | Yes (Moderation view) |
| Filter by Category, City/Area, Price, Condition | Yes | Yes | Yes | Yes | No | Yes | Yes |
| View listing detail & Seller Verified Badge | Yes | Yes | Yes | Yes | No | Yes | Yes |
| Complete NID + Live Selfie Verification | No (Sign up first) | Yes | N/A | No | No | No | No |
| Post / Edit / Renew Ad (max 5 `ACTIVE`) | No | No (Triggers Gate) | Yes (Own only) | No (View hidden ads read-only) | No | No | No |
| Mark Sold / Delete own ads | No | No | Yes (Own only) | No | No | No | No |
| Tap "Message Seller" & send/receive chat | No | No (Triggers Gate) | Yes (Own threads) | No (Chats locked) | No | No | No |
| Report listing or user | No | No (Tooltip shown) | Yes | No | No | No | No |
| Block / Unblock another user (via Settings) | No | No | Yes | No | No | No | No |
| Change Phone Number / Delete Account | No | Delete only | Yes (Delete blocked while any case/appeal/proposal is open) | No (Delete blocked while suspended) | No | No | No |
| File NID-Misuse Dispute (identity-theft claim) `[Proposed]` | Yes (after OTP) | Yes | Yes | Yes | Yes (appeal-only token) | No | No |
| Resolve NID Disputes / Recycled-SIM Reset `[Proposed]` | No | No | No | No | No | Review & recommend | Decide (dual approval for ban-list removal) |
| Handle Law-Enforcement / Identity Disclosure Requests `[Proposed]` | No | No | No | No | No | No | Yes (dual approval + legal sign-off) |
| View a reported chat thread `[Proposed]` | No | No | No | No | No | Yes (reported thread only, logged `CHAT_VIEWED`) | Yes (logged) |
| Submit / View Appeal `[Proposed]` | No | No | Yes (Listing removal) | Yes (Suspension) | Yes (Appeal-only token) | No | No |
| Review Manual KYC Queue (raw NID images) `[Proposed]` | No | No | No | No | No | Yes (`KYC_PENDING_MANUAL` only) | Yes (All + Fraud Appeals) |
| Moderate Listings (Approve / Remove only — never edit) `[Proposed]` | No | No | No | No | No | Yes | Yes |
| Triage & Resolve Reports `[Proposed]` | No | No | No | No | No | Yes (`LOW` / `MEDIUM` / `HIGH`) | Yes (All + Escalated Bans) |
| Issue Temporary Suspension `[Proposed]` | No | No | No | No | No | Yes | Yes |
| Issue Permanent NID-Level Ban `[Proposed]` | No | No | No | No | No | Recommend only | Yes (Approve / Execute) |
| Review & Decide Appeals `[Proposed]` | No | No | No | No | No | L1 Suspension / Listing (must not be issuer) | Final on NID Bans & Disputed Appeals |
| View Fraud Signals Dashboard `[Proposed]` | No | No | No | No | No | Read-only | Full access + thresholds |
| View Immutable Audit Logs `[Proposed]` | No | No | No | No | No | Own actions only | All admin actions + CSV |
| Manage Admin Roles & 2FA Resets `[Proposed]` | No | No | No | No | No | No | Yes |

### Permission Guardrails
- **Segregation of Duties on Appeals:** `appeal.reviewer_admin_id != enforcement.issued_by_admin_id`. An admin can never review an appeal against a suspension or listing removal they personally issued.
- **Admin Non-Edit Rule:** Support Admins and Super Admins can only **Approve** or **Remove** listings—they can never edit user-authored listing content or chat messages.
- **Least-Privilege PII Access:** Support Admins may only view raw NID images for records currently in `KYC_PENDING_MANUAL`. During Report Handling (Flow D.4), Support Admins see only verification status/date; raw NID inspection for fraud appeals is restricted to Super Admins with mandatory `KYC_RECORD_VIEWED` logging.
- **Server-Side Ownership (IDOR) Enforcement:** All user mutations (`Edit/Delete/Renew Listing`, `Read/Send Chat`, `Unblock`) verify resource ownership or thread participation server-side.
- **Unverified Report Guardrail:** To prevent anonymous report-spam, the Report button is disabled for `UNVERIFIED` users with tooltip `"Verify your identity to report listings."`

---

### Additional Permission Guardrails (Revision 2) `[Proposed, not in PRD]`
- **Four-Eyes for Irreversible Actions:** A permanent NID ban, and overturning one, requires two *different* Super Admins (proposer != approver). Proposals expire after 24h. The platform must therefore always have at least 2 active Super Admins.
- **Recusal:** An admin can never review a KYC record, report, or appeal about their own account, an account sharing their NID hash, or a case they previously decided/issued.
- **Chat Access Control:** Admins may open only the specific thread attached to a report via an explicit **View Chat** action. Every open writes `CHAT_VIEWED` to the Audit Log; no bulk chat search or export is allowed.
- **KYC Approval QA:** At least 5% of manual KYC approvals (randomly sampled) receive a second review by a different admin; per-admin approval-rate anomalies alert Super Admin.

---

## 5. Status Lifecycles

### 5.1 User Status Lifecycle

| Status | Description | Allowed Actions | Next Possible Statuses |
| :--- | :--- | :--- | :--- |
| `UNVERIFIED` | Signed up & OTP-confirmed; NID not verified | Read-only browsing, start KYC, delete account | `KYC_PENDING_MANUAL`, `VERIFIED`, `BANNED` (if duplicate banned NID), `DELETED` |
| `KYC_PENDING_MANUAL` `[Proposed]` | KYC package submitted; awaiting manual Support Admin review (every verification passes through this status) | Read-only browsing, view pending status | `VERIFIED`, `UNVERIFIED` (rejected/retry), `BANNED`, `DELETED` |
| `VERIFIED` | NID + live selfie passed; Verified Badge active | Browse, Post Ad, Chat, Report, Block/Unblock, Settings, Listing Appeal | `SUSPENDED`, `BANNED`, `DELETED` |
| `SUSPENDED` `[Proposed]` | Temporary restriction (7/14/30 days) for policy breach | Re-login allowed in read-only scope: browse, view hidden ads, submit/view Appeal | `VERIFIED` (auto-expiry job or appeal upheld), `BANNED` (account deletion is blocked while suspended) |
| `BANNED` | Permanent NID-level ban; `nid_hash` blocklisted | Restricted **appeal-only session token** (`GET /account/status`, `POST /appeals` only) | `VERIFIED` (only if Super Admin overturns on appeal) |
| `DELETED` | User voluntarily deleted account via Settings (Flow A.6); PII purged | None (account closed) | None (terminal; user may register fresh with clean unbanned NID) |

```
[UNVERIFIED] ──(Future auto, off)──────────────────────► [VERIFIED] ──(Self-Delete)──► [DELETED]
     │                                                    ▲  │
     └──(Submit KYC)──► [KYC_PENDING_MANUAL] ────────┘  │
                                  │                          ▼
                            (Admin Reject)             [SUSPENDED] ◄──(Appeal Upheld / Auto-Expiry)
                                  │                          │              │
                                  ▼                          ▼              ▼
                            [UNVERIFIED]               [BANNED] ◄──(Severe Fraud)
```

### 5.2 Listing Status Lifecycle

| Status | Description | Visible in Search? | Next Possible Statuses |
| :--- | :--- | :---: | :--- |
| `DRAFT` | Saved mid-creation or paused before checks | No | `PENDING_CHECK`, `DELETED_BY_SELLER` |
| `PENDING_CHECK` `[Proposed]` | Running automated photo/text/duplicate checks (15s timeout SLA) | No | `ACTIVE`, `REJECTED`, `FLAGGED_REVIEW` |
| `REJECTED` `[Proposed]` | Failed automated checks (scam/NSFW/prohibited); reason shown to seller | No | `PENDING_CHECK` (via Edit & Resubmit, max 2 retries), `DELETED_BY_SELLER` |
| `FLAGGED_REVIEW` `[Proposed]` | Held for Support Admin moderation (or auto-check service timeout fail-safe) | No | `ACTIVE`, `REMOVED_BY_ADMIN` |
| `ACTIVE` | Live on marketplace with Seller Verified Badge | Yes | `PENDING_CHECK` (on Edit), `SOLD`, `EXPIRED`, `DELETED_BY_SELLER`, `REMOVED_BY_ADMIN`, `HIDDEN_SUSPENSION` |
| `SOLD` | Marked sold by seller; chats become read-only | No | `ACTIVE` (seller **Undo** within 24h, if `expires_at > now_utc` and a listing slot is free), otherwise None (terminal) |
| `EXPIRED` | Reached 30-day `[Proposed]` TTL without renewal (or expired during suspension) | No | `ACTIVE` (via Renew), `DELETED_BY_SELLER` |
| `DELETED_BY_SELLER` | Soft-deleted by seller (or on account deletion) | No | None (terminal) |
| `REMOVED_BY_ADMIN` `[Proposed]` | Taken down by Support/Super Admin for policy/scam | No | `ACTIVE` (if listing appeal upheld & `expires_at > now`), `EXPIRED` (if upheld after TTL) |
| `HIDDEN_SUSPENSION` `[Proposed]` | Auto-hidden when seller is `SUSPENDED` | No | `ACTIVE` (if reinstated & `expires_at > now`), `EXPIRED` (if TTL passed during suspension), `REMOVED_BY_ADMIN` |

### 5.3 Report & Moderation Case Lifecycle `[Proposed, not in PRD]`

| Status | Description | Next Possible Statuses |
| :--- | :--- | :--- |
| `OPEN` | Created on user report; all reports about the same **reported user** (across their listings, chats and profile) are grouped into one Moderation Case with per-listing sub-items | `IN_REVIEW`, `DISMISSED` |
| `IN_REVIEW` | Atomically claimed by a Support Admin or Super Admin (15-min lock) | `ACTION_TAKEN`, `ESCALATED_SUPER_ADMIN`, `DISMISSED` |
| `ESCALATED_SUPER_ADMIN` | Escalated for permanent NID ban or complex fraud (or auto-escalated at 100% SLA breach) | `ACTION_TAKEN`, `DISMISSED` |
| `ACTION_TAKEN` | Listing removed, user warned/suspended/banned; all grouped reporters notified | None (terminal; linked to Appeal if appealed) |
| `DISMISSED` | No policy violation found; all grouped reporters notified | None (terminal) |

### 5.4 Chat Thread Status Lifecycle

> **Design rule (Revision 2):** The effective chat state is derived from a set of **lock flags** on the thread: `BLOCKED_BY_BUYER`, `BLOCKED_BY_SELLER`, `LISTING_CLOSED:<reason>`, `PARTY_RESTRICTED`. A thread is `ACTIVE` only when the set is empty. Clearing one flag (unblock, suspension lifted, listing renewed) **never** reactivates the thread while another flag remains. The statuses below are the *display states* shown to users, evaluated in priority order `LOCKED_MODERATION` > `BLOCKED` > `READ_ONLY_LISTING_CLOSED` > `ACTIVE`.

| Status | Description | Can Send Messages? | Next Possible Statuses |
| :--- | :--- | :---: | :--- |
| `ACTIVE` | Both buyer and seller are `VERIFIED`, no directed block exists, and listing is `ACTIVE` | Yes | `BLOCKED`, `READ_ONLY_LISTING_CLOSED`, `LOCKED_MODERATION` |
| `BLOCKED` | One or both parties have an active directed block (`blocker_id`, `blocked_id`) | No (Blocked user sees banner) | `ACTIVE` (only when **zero** active blocks remain between both parties & listing is `ACTIVE`) |
| `READ_ONLY_LISTING_CLOSED` | Listing became `SOLD`, `EXPIRED`, `DELETED_BY_SELLER`, or `REMOVED_BY_ADMIN` | No (Banner states exact reason) | `ACTIVE` (if `EXPIRED` renewed or `REMOVED_BY_ADMIN` appeal upheld) |
| `LOCKED_MODERATION` `[Proposed]` | One party is `SUSPENDED` or `BANNED` | No (Banner shown) | `ACTIVE` (if suspension lifted/expired & listing `ACTIVE`) |

---

## 6. Complete User Flows

### Section A: Shared Flows (Buyer & Seller)

#### A.1 Sign-Up & OTP Authentication
- **Entry Point:** User opens app/web and taps **Sign Up / Log In** (from home header, profile tab, or after tapping a gated action).
- **Preconditions:** User is unauthenticated (`Visitor`). Device has a valid Bangladeshi mobile number (`+880 1XXXXXXXXX`).
- **Happy Path:**
  1. **Screen: Auth Entry** — User enters `+880` mobile number and taps **Send OTP** (button disabled on tap; request carries `Idempotency-Key`).
  2. **System:** Validates format (`11` digits starting with `01[3-9]`), enforces multi-layer anti-SMS-pumping rate limits (**per-phone:** max 3/10m & 6/day; **per-IP:** max 10/10m; **per-device** + CAPTCHA/app attestation on burst), sends 6-digit SMS OTP (valid 3 minutes, UTC-evaluated) with primary + fallback Bangladesh SMS provider failover. The send is **synchronous**: the gateway result (including the fallback attempt) is returned to the user immediately, and a total failure shows the error without using up the user's OTP quota.
  3. **Screen: OTP Verification** — User enters 6-digit OTP and taps **Verify**.
  4. **System:** Validates OTP. If new user, creates `User` record (`status = UNVERIFIED`, `role = USER`, `created_at = now_utc`). Issues short-lived JWT access token (5–10 min) + refresh token.
  5. **Exit State:** User is logged in (`UNVERIFIED` or existing status) and redirected to Home Feed (or pending gated action; see Flow A.4).
- **Decision Points & Branches:**
  - *Invalid phone format:* Inline error `"Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX)."` Stay on Auth Entry.
  - *OTP expired (>3 min):* Inline error `"Code expired. Tap Resend OTP."` Resend button enabled.
  - *Wrong OTP (1–4 attempts):* Inline error `"Incorrect code. X attempts remaining."`
  - *Wrong OTP (5th attempt):* Lock OTP entry for 15 minutes; show `"Too many failed attempts. Try again in 15 minutes."`
  - *First sign-up:* Auth Entry requires an unchecked-by-default checkbox accepting the **Terms of Service and Privacy Policy**. A `consents` record (document type, version, `timestamp_utc`, IP, device ID) is stored; users must re-accept when versions change.
  - *`VERIFIED` account logging in from an unrecognized device after 30+ days idle (or when a risk flag is raised):* Valid OTP alone is **not enough**. The user is routed to **Flow A.7 (Manual Re-Verification Step-Up)**; until it passes, the session scope is `STEPUP_PENDING` (read-only browse only). A long idle gap is the signal that a recycled SIM may have changed hands. Any other new-device login with a valid OTP is allowed, sends `N-21` to trusted devices and by SMS, and marks the device trusted.
  - *Existing `SUSPENDED` account:* Issue session with read-only + appeal scope (can browse, view hidden ads, and submit/view Appeal; cannot post or chat).
  - *Existing `BANNED` account:* Issue **restricted appeal-only session token** scoped strictly to `GET /account/status` and `POST /appeals` (all marketplace/chat APIs return `403`). Show `"This account has been permanently banned"` with **Submit / View Appeal** CTA and a `"New owner of a recycled SIM?"` support link (allows Support Admin reset once the new owner verifies a clean, unbanned NID).
- **Failure & Edge Cases:**
  - *SMS gateway failure / timeout:* Do **not** consume the user's OTP rate limit; show `"Unable to send SMS right now. Please try again in a minute."`
  - *Network loss on Send/Verify:* Show `"No internet connection. Check your network and tap Retry."` Preserve entered phone number.
  - *App closed mid-OTP:* On reopen within 3 minutes, user starts at Auth Entry; re-entering phone lets them enter existing valid OTP or request a new one after cooldown.
  - *Session expired later:* Refresh token expired -> silent redirect to Auth Entry with toast `"Session expired. Please log in again."`

```
[Auth Entry: Enter +880 Phone]
       │
       ├──(Invalid Format / Rate Limit)──► [Inline Error]
       │
       ▼ (Valid)
[Send 6-Digit SMS OTP (3m TTL, Primary+Fallback Gateway)]
       │
       ├──(Gateway/Network Fail)──► [Do Not Count Quota + Retry Banner]
       │
       ▼
[OTP Screen: Enter Code]
       ├──(Wrong x5)──► [Lock 15m]
       ├──(Expired)───► [Tap Resend OTP]
       └──(Valid)─────► [Check Account Status]
                              ├──(BANNED)────► [Restricted Appeal-Only Token + Recycled SIM Help]
                              ├──(SUSPENDED)─► [Read-Only + Appeal Session]
                              └──(OK)────────► [Active Session: UNVERIFIED / VERIFIED]
```

#### A.2 Read-Only Browsing
- **Entry Point:** App launch / Website landing (`Visitor`, `UNVERIFIED`, or `SUSPENDED` user).
- **Preconditions:** None.
- **Happy Path:**
  1. **Screen: Home Feed** — System loads `ACTIVE` listings sorted by newest/location. Each card shows photo, title, price (BDT), City/Area, condition, and Seller **Verified Identity Badge**.
  2. User scrolls, searches, applies filters, and opens **Listing Detail** (see Flow B.1).
  3. **Exit State:** User views listing details freely; no data mutated.
- **Decision Points & Branches:**
  - *User taps **Post Ad** or **Message Seller**:*
    - If `Visitor`: Redirect to **A.1 Sign-Up/OTP**, storing `intended_action` (`POST_AD` or `MESSAGE_SELLER:<listing_id>`).
    - If `UNVERIFIED`: Redirect to **A.3 Verification Gate**, storing `intended_action`.
    - If `KYC_PENDING_MANUAL`: Show modal `"Your identity verification is under review (usually within 24 hours). You can browse while you wait."`
    - If `SUSPENDED`: Show modal `"Your account is suspended until [Date]. You can browse read-only or view your appeal status."`
- **Failure & Edge Cases:**
  - *No listings match filters:* Empty state `"No verified listings found in [Area]. Try expanding to [City] or clearing filters."`
  - *Network loss while scrolling:* Inline banner `"Unable to load more listings. Pull to retry."`

#### A.3 Identity Verification Gate (Manual NID + Live-Challenge Review)
- **Entry Point:** `UNVERIFIED` user taps **Post Ad** (publish), **Message Seller**, or **Verify Identity** in Profile.
- **Preconditions:** Authenticated user with `status = UNVERIFIED` and no active KYC submission. Working camera and camera permission (gallery upload is blocked). Works on Android, iOS and web. **Every submission is reviewed manually**; the system performs no external NID lookup, no automated face match and no auto-approval. Client-side checks are limited to blur/glare/darkness and format validation.
- **Happy Path:**
  1. **Screen: Verification Intro & Consent** — Explains why NID verification is required, that **staff will view your NID and video**, how data is encrypted and retained, and shows the explicit consent checkbox (`"I consent to Becha-Kena staff reviewing my NID and live video for identity verification."`). User checks the box and taps **Continue**. System stores a versioned `consents` record (`kyc_consent_v`, `timestamp_utc`, IP, device ID).
  2. **Screen: Enter Your Details** — User types **Full Name (as on NID)**, **NID Number**, and **Date of Birth**. An optional free on-device OCR may pre-fill these fields; the user must confirm every value. Bangla digits (`০-৯`) are normalized to `0-9`, spaces/hyphens stripped, NID must match `^(\d{10}|\d{13}|\d{17})$`, and age must satisfy `18 <= age <= 120` evaluated in `Asia/Dhaka` (`UTC+6`). For 17-digit NIDs the first 4 digits must equal the birth year (format rule to be confirmed against NID documentation).
  3. **Screen: NID Front Capture** — Camera overlay guides alignment; client checks blur/glare; user captures and confirms readability.
  4. **Screen: NID Back Capture** — Same as above.
  5. **Screen: Live Challenge** — System shows a random **4-digit one-time code** (valid 5 minutes) and prompts: `"Hold your physical NID beside your face, slowly turn your head left then right, and say the code out loud."` User records a **3-5 second video**; the app extracts still frames.
  6. **System pre-checks (no external API, no cost):** format, age, and a duplicate/banned check using `nid_hash = HMAC-SHA256(kms_key, normalized_typed_nid)` against `users` and `banned_nid_hashes`. A duplicate or banned match is **never shown to the user**; it is silently added as a flag (`DUPLICATE_NID` / `BANNED_NID`) on the submission and raises a fraud signal (anti-enumeration: every user sees the same result).
  7. **System:** Creates a `kyc_submissions` record (`PENDING`, type `NEW`), sets `User.status = KYC_PENDING_MANUAL`, stores the files in the private Google Cloud bucket, and sends `N-04`.
  8. **Screen: Submitted** — `"Submitted for review. We'll notify you within 24 hours."` The user may keep browsing and may prepare a **draft listing** `[Proposed]` (publishing and chat stay locked until `VERIFIED`).
  9. **Admin review (Flow D.2):** Approve -> `VERIFIED`, `N-02`; the user opens the app via the notification and continues in **Flow A.4**. Reject -> `UNVERIFIED` with a structured reason (`N-03`).

```
[Consent] ──(Decline)──► [Return to Browse (UNVERIFIED)]
    │ (Accept)
    ▼
[Camera Check] ──(Denied / No Camera)──► [Permission Screen + Open OS Settings]
    │
    ▼
[Type Name / NID# / DOB] ──(Invalid format / Underage)──► [Inline Error; underage attempt logged]
    │
    ▼
[NID Front + Back Capture] ──(Blurry/Glare)──► [Retake Prompt]
    │
    ▼
[Live Challenge Video + One-Time Code]
    │
    ▼
[Pre-checks: HMAC duplicate/banned -> silent flags only]
    │
    ▼
[KYC_PENDING_MANUAL] ──► [D.2 Manual Review (SLA 24h)]
        ├──(Approve)────────────► [VERIFIED + N-02] ──► [A.4]
        ├──(Request Recapture)──► [UNVERIFIED-resubmit window 7d, not counted as rejection]
        ├──(Reject)─────────────► [UNVERIFIED + N-03 reason]
        └──(Suspected Forgery)──► [Escalate to Super Admin -> D.5]
```

- **Decision Points, Failures & Edge Cases:**
  - *Camera permission denied or no camera:* `"Camera access is required to scan your NID and record a live video"` with **Open Device Settings**; no gallery upload.
  - *Poor-quality image:* Client-side check blocks upload: `"Photo is too blurry/dark. Place NID on a flat, well-lit surface and retake."` If an admin still cannot read it, they choose **Request Recapture** (see D.2).
  - *Invalid or inconsistent typed data:* Inline errors, e.g. `"Enter a valid 10, 13, or 17-digit NID number."`
  - *Underage (< 18) or impossible DOB:* Immediate rejection `"You must be 18 or older to use Becha-Kena."` The status stays `UNVERIFIED`, no admin time is used, and the attempt is logged (3 attempts per device block verification for 30 days).
  - *Duplicate or banned NID:* Silent flag only (Step 6). A banned match goes to Super Admin as `HIGH`; the account is banned only after an admin confirms the match from the images. A duplicate with another active account cannot be approved (reason `NID_UNAVAILABLE`, generic message).
  - *Submission limits (bounds reviewer workload):* One active submission at a time. Maximum **3 rejected submissions per 30 days** (recapture requests do not count); after that, verification is locked for 30 days with `"Too many unsuccessful submissions. Try again on [date] or contact support."` Lifetime cap of **6 rejections**, then support-only. `SUSPECTED_FORGERY` counts as 3 rejections immediately and triggers Super Admin review.
  - *Network loss / app closed mid-step:* Files upload individually with retry. Draft data is kept only in encrypted app-private (or WebCrypto) storage for 30 minutes, then wiped on submit, cancel, logout or expiry. After submission nothing is kept on the device.
  - *Queue delay beyond 24h:* No auto-approval; the SLA watchdog alerts admins (D.2). The user keeps seeing the pending message.
  - *User deletes account while pending:* The submission is cancelled and its files are purged immediately (unless an open case exists, see A.6).
  - *Pending intent:* The original action (`POST_AD` or `MESSAGE_SELLER:<listing_id>`) is stored server-side for 7 days so it survives the wait; afterwards it is cleared and the user returns to Home.

#### A.4 Return-to-Original-Action After Verification
- **Entry Point:** User opens the app after approval (via the `N-02` Push/SMS deep link, or on next launch) following Manual Review D.2.
- **Preconditions:** `User.status == VERIFIED`; `intended_action` stored in session/state.
- **Happy Path:**
  1. User taps **Continue** on the `"You're Verified!"` screen.
  2. **System:** Checks `intended_action`:
     - If `POST_AD` -> Navigates directly to **Post Ad Form (Flow C.1)**.
     - If `MESSAGE_SELLER:<listing_id>` -> Checks listing is still `ACTIVE`, then opens **Direct Chat (Flow B.3)** for that listing.
     - If `NONE` -> Navigates to Home Feed.
- **Failure & Edge Cases:**
  - *Listing became `SOLD` or `REMOVED` while user was verifying:* Show Listing Detail with banner `"This item is no longer available"` and a **Browse Similar Items** button.

#### A.5 Account Settings, Blocked Users & Phone Number Change
- **Entry Point:** Authenticated user opens **Profile > Settings**.
- **Preconditions:** User logged in (`VERIFIED` for full settings; `UNVERIFIED` / `SUSPENDED` see limited options).
- **Happy Path (Profile & Notifications):**
  1. View own **Verified Identity Badge**, masked phone number, and edit **Display Name** (3-30 chars; must not impersonate brands/staff or contain phone numbers/URLs; the listing and chat header always also show the NID-verified **first name** next to the badge) / default **City & Area**.
  2. Access **In-App Notifications Inbox** (90-day history of all non-OTP alerts with unread badge).
- **Happy Path (Blocked Users & Unblock):**
  1. User taps **Blocked Users** -> System loads all active directed blocks (`blocker_id == current_user_id`).
  2. User taps **Unblock** next to a user -> Confirms -> System deletes directed `(blocker_id, blocked_id)` record.
  3. **System:** Checks if the *other* party still has an active block against this user. Only if **zero** active blocks remain between both users AND the linked listing is `ACTIVE`, transitions `ChatThread.status` from `BLOCKED` back to `ACTIVE`.
- **Happy Path (Change Phone Number / SIM Re-Binding — `VERIFIED` Users):**
  1. User taps **Change Phone Number** -> Enters new `+880` number (must not be bound to another active account) -> Verifies new number via 6-digit SMS OTP (same rate limits as A.1).
  2. **System:** Re-binds `User.phone_number` while preserving `VERIFIED` status and `nid_hash` (no duplicate-NID error). Revokes old-device sessions if requested.
  3. *Lost old SIM branch:* If user cannot log in on old SIM, they tap `"Lost access to old number?"` on Auth Entry -> completes OTP on new SIM + a fresh manual KYC submission (routed to D.2) whose admin-confirmed NID hash must equal the account's `nid_hash`, which then migrates the phone binding.

#### A.6 Logout & Account Deletion / Data Erasure
- **Entry Point:** User taps **Log Out** or **Delete Account** in **Profile > Settings**.
- **Preconditions:** Authenticated user (`UNVERIFIED`, `VERIFIED`, or `SUSPENDED`).
- **Happy Path (Logout):**
  1. User taps **Log Out** -> System revokes current refresh token, adds access token to short-lived Redis revocation cache, wipes any encrypted local KYC draft, and returns to Home Feed (`Visitor`).
- **Deletion Guard:** Deletion is blocked (`"You can't delete your account while a report, appeal, suspension or unpaid seller fee invoice is open."`) when the user is `SUSPENDED`, or has an open Moderation Case, appeal, ban proposal, or `PENDING`/`OVERDUE` seller fee invoice. If the user received any strike or suspension in the last 12 months, the system retains `nid_hash` plus an enforcement summary after deletion (retention basis to be confirmed with counsel) so the history is restored if they re-register with the same NID. This closes the "delete to reset strikes" loophole.
- **Happy Path (Account Deletion):**
  1. User taps **Delete Account** -> Sees warning: `"Deleting your account will permanently remove your active listings and lock your chats. This cannot be undone."`
  2. User confirms via OTP re-verification (or confirmation modal) -> **System (ACID Transaction + Outbox):**
     - Sets `User.status = DELETED`.
     - Sets all user's `ACTIVE`/`DRAFT`/`EXPIRED`/`HIDDEN_SUSPENSION` listings to `DELETED_BY_SELLER`.
     - Sets all user's active `ChatThread`s to `READ_ONLY_LISTING_CLOSED`.
     - Revokes all active sessions/tokens and disconnects WebSockets.
     - Purges personal PII and NID images per Section 10 retention schedule (retaining `nid_hash` **only** if the account was `BANNED` to prevent ban evasion).
  3. **Exit State:** User is logged out and shown `"Your account has been deleted."`

---

#### A.7 Manual Re-Verification Step-Up (Recycled SIM / New Device) `[Proposed, not in PRD]`
- **Entry Point:** A `VERIFIED` user logs in with a valid OTP from an unrecognized device after 30+ days idle, or after a risk flag (e.g., repeated OTP failures or abnormal location change).
- **Preconditions:** `User.status == VERIFIED`; session scope `STEPUP_PENDING`.
- **Happy Path:**
  1. **Screen: Confirm It's You** — `"For your safety, please verify your identity again on this device."`
  2. User repeats the A.3 capture (typed details, NID front/back, live-challenge video with a new code).
  3. **System:** Creates a `kyc_submissions` record of type `STEP_UP` and queues it for manual review. Chat and posting stay locked for this session; the account's listings stay `ACTIVE` unless a takeover flag is set.
  4. **Admin (D.2):** Confirms the card and face as in A.3, then the system compares the **admin-confirmed NID hash** with the account's stored `nid_hash`. Equal -> approve: device added to `trusted_device_ids`, scope upgraded to `FULL`, `N-21` sent. No stored reference images are needed.
- **Decision Points & Failures:**
  - *Hash mismatch or face mismatch:* The account is flagged `POSSIBLE_TAKEOVER`, listings are hidden (`HIDDEN_SUSPENSION`, reason `TAKEOVER_CHECK`), trusted devices are alerted (`N-21`), and the user is offered **This isn't my account / I'm the new owner of this number** -> Flow D.11.
  - *3 failed step-ups in 24h:* The step-up is locked for 24 hours.
  - *Camera unavailable / network loss:* Resumes from the last step within 30 minutes; otherwise restarts.
  - *Trade-off:* Each step-up consumes reviewer time; the 30-day idle trigger keeps volume low while still catching recycled SIMs. Owner may tighten or loosen it.

#### A.8 NID Misuse Dispute (Identity-Theft Claim) `[Proposed, not in PRD]`
- **Entry Point:** Verification rejection screen (`Report NID misuse`), or the `BANNED` appeal-only screen.
- **Preconditions:** User has completed OTP (any non-deleted status).
- **Happy Path:**
  1. **Screen: Report NID Misuse** — User enters NID number and DOB, completes a live selfie/liveness check, and optionally uploads supporting evidence (max 3 files, same limits as appeals).
  2. **System:** Creates a `nid_disputes` record (`OPEN`, priority `HIGH`) and routes the submitted card and live video to Super Admin for manual comparison with the registered account's retained **evidence pack** (NID front + one still frame). The claimant is told only `"We received your report."` (no disclosure of whether the NID is registered).
  3. **Admin (D.11):** Super Admin reviews. If the claimant is the true owner: the fraudulent account is suspended/banned, its `nid_hash` binding is removed, the claimant may verify, and the claimant's NID is **not** left on the ban list. Outcome notification `N-22`.
- **Failure & Edge Cases:** Admin finds the claimant's video does not match the card -> closed with `"We couldn't confirm your identity. You can contact support."`; limited to 3 disputes per NID/device per 30 days.

---

### Section B: Buyer Flows

#### B.1 Discovery & Filtering
- **Entry Point:** Home Feed or Search Bar.
- **Preconditions:** Any non-`BANNED` role (`Visitor`, `UNVERIFIED`, `VERIFIED`, `SUSPENDED`).
- **Happy Path:**
  1. **Screen: Home / Search** — Buyer enters keyword (max `100` chars, sanitized) or selects a Category (**Smartphones**, **Laptops**, **Electronics**).
  2. Buyer opens **Filters** and selects:
     - **City / Area** (`City` required before selecting `Area`, e.g., `Dhaka > Dhanmondi`)
     - **Price Range** (`min_price >= 0`, `max_price >= min_price`, BDT)
     - **Condition** (`Brand New`, `Used - Like New`, `Used - Good`, `Used - Fair`)
  3. Buyer taps **Apply Filters**.
  4. **System:** Queries `listings` where `status = ACTIVE` matching filters, sorted by newest or price.
  5. **Exit State:** Filtered list displayed; filter chips remain visible for quick removal.
- **Failure & Edge Cases:**
  - *Negative price or Min price > Max price:* Inline validation `"Enter valid prices (minimum cannot exceed maximum)."`
  - *Network loss:* Cached last-loaded feed remains visible with `"Offline — showing saved results"` banner.

#### B.2 Listing Detail & "Message Seller" Gate
- **Entry Point:** Buyer taps a listing card from Search/Feed.
- **Preconditions:** Listing exists.
- **Happy Path:**
  1. **Screen: Listing Detail** — Displays photo carousel, title, price (BDT), condition, category-specific specs, City/Area, description, posted date, Seller name + **Verified Identity Badge**, and **Message Seller** CTA.
  2. Buyer taps **Message Seller**.
  3. **System:** Checks auth, verification & blocks:
     - If `Visitor` -> **Flow A.1 (Sign-Up/OTP)** -> **Flow A.3 (Verification)** -> **Flow A.4**.
     - If `UNVERIFIED` -> **Flow A.3 (Verification)** -> **Flow A.4**.
     - If `SUSPENDED` -> Modal `"Your account is suspended until [Date]."`
     - If `VERIFIED` -> Checks directed block table in both directions. If no block exists and `Listing.status == ACTIVE`, creates or opens `ChatThread` (`status = ACTIVE`) and navigates to **Flow B.3**.
- **Decision Points & Branches:**
  - *Buyer is Seller of this listing:* **Message Seller** button is replaced by **Manage Ad** (links to Flow C.2).
  - *Either party has blocked the other:* **Message Seller** is disabled with `"You cannot message this user."`
  - *Listing changed to `SOLD` / `REMOVED` just before tap:* Toast `"This listing is no longer active."` Page refreshes to show unavailable banner.

#### B.3 Direct Chat, Negotiation & Meetup / Self-Arranged Delivery
- **Entry Point:** Buyer taps **Message Seller** (or opens existing thread from **Messages** tab).
- **Preconditions:** Both Buyer and Seller `status == VERIFIED`; `ChatThread.status == ACTIVE`; `Listing.status == ACTIVE`; server confirms `auth.user_id IN chat.participants`.
- **Happy Path:**
  1. **Screen: Chat Thread** — Top bar shows Seller's name, **Verified Identity Badge**, and pinned Listing summary card (photo, title, price). Safety banner at top: `"Never send advance payments to strangers. Meet in a safe public place and inspect the item first."`
  2. Buyer sends text message (`1–1000` trimmed chars; empty/whitespace-only blocked; rendered strictly as plain text with XSS sanitization and warning on external URLs) or taps quick-reply (`"Is this still available?"`).
  3. **System:** Validates `Listing.status == ACTIVE`, `ChatThread.status == ACTIVE`, and neither participant is revoked/suspended in Redis cache -> Saves message, updates `ChatThread.last_message_at`, pushes real-time WebSocket message + push notification (`N-08`, suppressed if recipient has thread open).
  4. Buyer and Seller negotiate price and choose fulfillment:
     - **Option 1 (Meetup):** Agree on public location, date, and time in chat.
     - **Option 2 (Self-Arranged Delivery):** Agree on courier/cash-on-delivery externally (platform does not manage logistics or payments).
  5. After inspecting and paying directly, Seller marks listing `SOLD` (Flow C.2).
  6. **Exit State:** `ChatThread` transitions to `READ_ONLY_LISTING_CLOSED` with banner `"Seller marked this item as Sold."` (`N-09`).
- **Failure & Edge Cases:**
  - *Listing sold/deleted/removed mid-chat (including exact race condition):* `POST /messages` returns `409 LISTING_CLOSED`; WebSocket pushes immediate state update locking input bar with exact reason (`Sold` / `Expired` / `Deleted` / `Removed`).
  - *WebSocket silent drop / app backgrounded:* On reconnect or foreground, client calls `GET /chats/:id/sync?since=last_msg_id` to fetch missed messages and refresh thread/listing status.
  - *Network loss while sending:* Message shows `"Failed to send — Tap to retry"` locally without losing typed text.
  - *Abusive or spam messages:* Rate-limit (`>10 messages/min` triggers 60s cooldown); Buyer can tap **Report** or **Block** directly from chat header (Flow B.4).
  - *Seller suspended/banned mid-chat:* Server immediately disconnects Seller's WebSocket and transitions `ChatThread` to `LOCKED_MODERATION`; Buyer sees `"This chat is locked because the other account is currently restricted."` (`N-09`).

#### B.4 Report Listing or Seller & Block Seller
- **Entry Point:** Buyer taps `⋮` menu on **Listing Detail** or **Chat Thread** header -> selects **Report** or **Block User**.
- **Preconditions:** Buyer `status == VERIFIED` (`UNVERIFIED` users see disabled Report button with tooltip `"Verify your identity to report listings."`).
- **Happy Path (Report)** `[Proposed, not in PRD]`:
  1. **Screen: Report Modal** — Buyer selects reason:
     - `Advance payment / Scam attempt` (**HIGH** priority)
     - `Suspected stolen goods` (**HIGH** priority)
     - `Fake or misleading listing` (**MEDIUM** priority)
     - `Abusive / Harassment in chat` (**HIGH** priority)
     - `Spam / Duplicate ad` (**LOW** priority)
     - *(Seller-side reasons shown when a seller reports a buyer)* `Scam / Phishing attempt` (**HIGH**), `Abusive / Harassment in chat` (**HIGH**), `No-show / Bad faith` (**MEDIUM**; requires the listing to have a *Sold to*/meetup agreement in chat, otherwise it is logged as a signal only)
  2. Buyer adds optional note (max `500` chars) and taps **Submit Report** (button disabled on tap; `Idempotency-Key` attached).
  3. **System:** Creates `Report` (`status = OPEN`), links `listing_id` / `reported_user_id` / `chat_id`. Groups the report into the single open Moderation Case for the **reported user** (a scammer with many listings yields one case). Case priority is recalculated to the highest reason, `sla_deadline_at` is recomputed from the new priority (never extended), and all reporter IDs are kept for outcome notifications.
  4. **Exit State:** Confirmation `"Thank you. Our team will review your report."` Buyer is offered a one-tap **Block this user** option.
- **Happy Path (Block):**
  1. Buyer taps **Block User** -> Confirmation modal `"Block [Seller Name]? They won't be able to message you or view your chats."`
  2. Buyer confirms -> **System:** Inserts directed block record `(blocker_id = buyer_id, blocked_id = seller_id)`; sets `ChatThread.status = BLOCKED`; sends **no** notification to the blocked user.
  3. **Exit State:** Chat input disabled with `"You blocked this user. Unblock in Settings."` (links to Flow A.5).
- **Failure & Edge Cases:**
  - *False or abusive reporting:* Reports closed as `DISMISSED` with `bad_faith = true` add a reporter strike; 3 bad-faith reports in 90 days restrict that user's reporting for 30 days and alert admins. Reports never auto-hide a listing on their own.
  - *Duplicate report by same user on same target within 24h:* Show `"You already reported this. Our team is reviewing it."`
  - *Network loss:* Preserve selected reason/note and show **Retry**.

---

### Section C: Seller Flows

#### C.1 Post Ad (Category Form, Photo Rules, Automated Checks, Publish)
- **Entry Point:** User taps **Post Ad** (from bottom nav / header).
- **Preconditions:** Authenticated user. If `UNVERIFIED`, routes through **Flow A.3 (Verification Gate)** then **A.4**. Must be `VERIFIED`, have **no `OVERDUE` seller fee invoices**, and have **fewer than 5 listing slots in use** (slots = `ACTIVE` + `PENDING_CHECK` + `FLAGGED_REVIEW` + `HIDDEN_SUSPENSION`; `DRAFT`, `REJECTED`, `SOLD`, `EXPIRED`, `DELETED_BY_SELLER` and `REMOVED_BY_ADMIN` do not count; every status change flips a `slot_held` flag and the counter in one transaction, and a daily job reconciles the counter; reinstatement after Undo Sold, an upheld appeal or a lifted suspension needs a free slot, otherwise the listing returns as `EXPIRED` so the seller can renew when a slot opens). The slot is reserved atomically inside the publish transaction (`active_slot_count`), so concurrent publishes cannot exceed 5, and an admin approval never pushes a seller above the cap.
- **Happy Path:**
  1. **Screen: Category Selection** — Seller chooses **Smartphones**, **Laptops**, or **Electronics**.
  2. **Screen: Listing Form** — Seller fills required fields:
     - **Photos (`2` to `6` images):** Uploaded individually with per-thumbnail progress bars and per-photo retry on failure. Validated **both client-side and server-side** (magic-byte MIME `JPEG/PNG/WebP`, `<= 5MB/photo`, resolution `>= 600x600px`). Server decodes in sandboxed worker, **strips all EXIF metadata (including GPS coordinates)**, compresses/resizes, and tags unlinked uploads as `temp` (24h auto-purge if listing is never committed).
     - **Title** (`10–80` chars, e.g., `"Samsung Galaxy S23 Ultra 256GB"`).
     - **Per-Category Schema:**
       - *Smartphones:* Brand, Model, Storage, RAM, Condition, Box/Charger Included (Yes/No), **IMEI** (15 digits, Luhn-validated; stored only as a keyed hash plus last 4 digits for display; second IMEI optional for dual-SIM).
       - *Laptops:* Brand, Model, Processor, RAM, Storage, Screen Size, Condition.
       - *Electronics:* Sub-type (e.g., Camera, Headphones, Monitor, Console, Other), Brand, Model, Condition.
     - **Condition:** `Brand New`, `Used - Like New`, `Used - Good`, `Used - Fair`.
     - **Price (BDT):** Integer between **`100` and `50,00,000` BDT** (optional `"Negotiable"` toggle).
     - **City & Area** (`City` required before `Area`, e.g., `Dhaka > Mirpur`).
     - **Description** (`20–1500` chars; no external payment links or phishing URLs).
  3. Seller taps **Publish Ad** (button disabled on tap; request carries `Idempotency-Key`).
  4. **System:** Verifies active listing count `< 5`, creates `Listing` (`status = PENDING_CHECK`), links uploaded media, and runs automated checks (`15s` timeout SLA; auto-retry up to 2x) `[Proposed]`:
     - Prohibited/illegal keywords & scam patterns (e.g., `"send advance bKash"`, `"iCloud locked"`).
     - Duplicate checks: same-seller identical photos/title **and cross-seller perceptual-hash (pHash) photo matching** (a photo already used by a different seller routes to `FLAGGED_REVIEW`); IMEI hash checked for (a) active listings by another seller and (b) a **reported-stolen IMEI list** fed by victim reports (match -> `FLAGGED_REVIEW` with `HIGH` priority case). Duplicate-ad blocking applies only to non-terminal listings, so relisting after `SOLD`/`DELETED` is allowed.
     - Image safety check (NSFW / non-product / screenshot-only check).
  5. **System:** All checks pass -> Updates `Listing.status = ACTIVE`, `published_at = now_utc`, `expires_at = now_utc + 30 days`.
  6. **Exit State:** Seller sees `"Your ad is live!"` with **View Ad** CTA and Seller **Verified Identity Badge** attached (`N-05`).

```
[Tap Post Ad] ──(Not VERIFIED)──► [Flow A.3 Verification Gate] ──► [Flow A.4]
      │ (VERIFIED & Active Ads < 5)
      ▼
[Select Category: Smartphones / Laptops / Electronics]
      │
      ▼
[Fill Schema + Per-Photo Upload (2-6, Server Validated, EXIF Stripped)]
      │
      ▼
[Automated Checks (PENDING_CHECK, 15s SLA + 2 Retries)]
  ├──(Clear Violation: Scam/Stolen/NSFW)──► [REJECTED + Reason (N-16; Edit/Resubmit max 2x)]
  ├──(Borderline / Check Service Timeout)─► [FLAGGED_REVIEW -> Admin D.3]
  └──(Pass)───────────────────────────────► [ACTIVE (30-Day TTL, N-05)]
```

- **Decision Points, Failures & Edge Cases:**
  - *Active listing cap reached (`>= 5 ACTIVE`):* Block submission with `"You already have 5 active listings. Mark an existing ad as sold or delete one before posting a new ad."`
  - *Photo rules failed or corrupted file:* Per-photo error `"Upload 2 to 6 clear photos (JPEG/PNG/WebP, >=600x600px, <=5MB)."` Corrupt image returns `"Unsupported or corrupted image"` without crashing workers.
  - *Partial upload network drop:* Succeeded photos remain attached; failed thumbnails display individual **Retry** button.
  - *Automated check timeout / service unavailable (after 2 retries):* Fail-safe routes listing to `FLAGGED_REVIEW` (`trigger = "Automated check unavailable"`) so it never gets stuck in `PENDING_CHECK`; seller sees `"Your ad is under review and will be live shortly."`
  - *Clear violation (`REJECTED`):* Seller notified (`N-16`) with exact reason; Seller may tap **Edit & Resubmit** (re-enters `PENDING_CHECK`, max 2 retries) or delete.
  - *Duplicate ad detected:* Blocked with `"You already have an active listing for this item. Edit or renew your existing ad."`
  - *App closed mid-form:* Form fields and uploaded photo references auto-saved as `DRAFT` locally; reopening **Post Ad** offers `"Resume Draft"` or `"Discard"`.
  - *Seller `SUSPENDED` or `BANNED` before tapping Publish:* Server checks Redis status cache, rejects with `403`, and redirects to restriction notice.

#### C.2 Manage Ads (Edit, Mark as Sold, Delete, Renew, Auto-Expire)
- **Entry Point:** Seller opens **My Ads** tab.
- **Preconditions:** Seller `status == VERIFIED` (or `SUSPENDED` viewing `HIDDEN_SUSPENSION` ads read-only). Server enforces `listing.seller_id == auth.user_id` on every mutation.
- **Happy Path (per action):**
  - **Edit:** Seller taps **Edit** on `ACTIVE`, `DRAFT`, or `REJECTED` (if retries < 2) ad -> Updates fields/photos (category, brand/model, IMEI and condition are **locked** once any chat exists on the listing; price/description/photo edits write an immutable `listing_revisions` entry, notify every chat counterparty (`N-20`), and show an `Edited` marker; each chat keeps a snapshot of the listing as it was when the thread started) -> Listing temporarily hides under `PENDING_CHECK` while automated checks re-run -> Returns to `ACTIVE` (or `FLAGGED_REVIEW` / `REJECTED`).
  - **Mark as Sold & Flat Seller Fee:** Seller taps **Mark as Sold** -> Confirms (with fee notice: `"A flat platform fee of [X] BDT applies to sold ads, due within 7 days"`) -> **System (ACID Transaction + Outbox):** sets `Listing.status = SOLD`, creates a `seller_fee_invoices` record (`status = PENDING`, `due_at = now_utc + 7 days`), transitions all linked `ChatThread`s to `READ_ONLY_LISTING_CLOSED`, and sends `N-09` (buyers) + `N-24` (seller fee invoice).
  - **Settling Seller Fee:** Seller pays the flat fee via a local Bangladesh gateway (e.g., SSLCommerz / bKash Merchant) strictly for platform fee invoices (no buyer-seller escrow). If unpaid past 7 days (`OVERDUE`), posting new ads and renewing expired ads are blocked until settled (`N-24`). Each invoice has a sequential invoice number and a VAT line (rate to be confirmed with an accountant); duplicate or late payments are credited, never refunded in cash; a daily reconciliation job re-checks `PENDING`/`OVERDUE` invoices with the gateway so a missed webhook cannot leave a paid invoice open.
  - **Sold To & Undo:** When confirming *Mark as Sold*, the seller may select which chat participant bought it (optional; used as transaction evidence for no-show reports). **Undo Sold** is available for 24h and restores `ACTIVE` if the listing has not expired and a slot is free; chats reopen per the lock-flag rule. If the linked fee invoice is still `PENDING`, it is automatically `VOIDED`; if already `PAID`, it converts into a 1-ad fee credit for the seller's next sold listing.
  - **Buyer-Confirmed Sales (fee-evasion control):** When a seller deletes, or the system expires, a listing in which at least one chat has messages from both sides, each such buyer receives a one-tap prompt (`N-25`): `"Did you buy [Title]?"` (Yes / No). The first `Yes` marks the listing `sale_source = BUYER_CONFIRMED` and creates the same flat-fee invoice (7-day due date) with a notice to the seller (`N-26`). The seller may dispute it within 7 days (an appeal of type `FEE_INVOICE`); a Support Admin decides, and a false confirmation counts as bad faith for the buyer. Listings removed by an admin never generate a prompt, and prompts expire after 7 days.
  - **Fee-Evasion Signal:** A seller whose listings are repeatedly deleted or expired after buyer chats without a `Sold` mark raises a `FEE_EVASION_SUSPECTED` signal in `fraud_signals` for Support Admin review; confirmed repeated evasion can limit posting.
  - **Delete:** Seller taps **Delete** -> Confirms -> **System (ACID Transaction + Outbox):** sets `Listing.status = DELETED_BY_SELLER`, removes from search, transitions linked chats to `READ_ONLY_LISTING_CLOSED` (`N-09`).
  - **Auto-Expire & Renew:**
    - At Day 27 (`N-06`), seller receives expiry warning. At `now_utc >= expires_at` (Day 30) `[Proposed]`, scheduled job sets `Listing.status = EXPIRED`, locks linked chats (`N-09`), and notifies seller (`N-06`).
    - Seller taps **Renew** on an `EXPIRED` ad (provided active listing count `< 5`) -> `Listing.status = ACTIVE`, `expires_at = now_utc + 30 days`; linked chats reopen to `ACTIVE` (unless blocked).
- **Failure & Edge Cases:**
  - *Seller tries to edit a `REMOVED_BY_ADMIN` listing:* Edit disabled; shows `"Removed by moderation: [Reason]"` with **Submit Appeal** button (1 appeal allowed via Flow D.6).
  - *Network loss during Mark Sold / Delete:* Action fails gracefully with `"Could not update listing. Try again."`; ACID rollback guarantees status consistency.

#### C.3 Receiving Chats, Negotiating, Reporting & Blocking Buyers
- **Entry Point:** Seller taps push notification (`N-08`) or opens **Messages** tab.
- **Preconditions:** Seller `status == VERIFIED`; Buyer `status == VERIFIED`; server verifies thread participation.
- **Happy Path:**
  1. **Screen: Messages Inbox** — Lists threads with Buyer name, **Verified Identity Badge**, listing thumbnail, unread indicator, and last message preview.
  2. Seller opens thread, sees Buyer's verified badge and safety banner.
  3. Seller replies, negotiates price, and agrees on public meetup or self-arranged delivery.
  4. Upon completion, Seller marks listing `SOLD` (Flow C.2).
- **Decision Points & Branches:**
  - *Buyer asks for seller's NID photo or advance fee / phishing link:* Seller taps `⋮` -> **Report Buyer** (Flow B.4, grouped Moderation Case) and/or **Block Buyer** (inserts directed `(seller_id, buyer_id)` block; `ChatThread.status = BLOCKED`).
  - *Buyer no-show at meetup:* Seller can **Report Buyer (`No-show / Bad faith`)** `[Proposed]` -> Admin logs strike/pattern in Fraud Signals (Flow D.7).

---

### Section D: Admin Flows `[Proposed, not in PRD]`

> **Note:** All flows in Section D are **`[Proposed, not in PRD]`** extensions designed to operationalize the PRD's verification fallback, listing accountability, and permanent NID-level bans.

#### D.1 Admin Login with Role-Based Access, 2FA & Hardening `[Proposed, not in PRD]`
- **Entry Point:** Admin navigates to internal Admin Portal URL (`/admin/login`).
- **Preconditions:** Active account provisioned by a Super Admin (`role IN (SUPPORT_ADMIN, SUPER_ADMIN)`) with TOTP 2FA enabled. Production access enforces HTTPS/HSTS, mandatory IP allowlist/VPN, HttpOnly/SameSite secure cookies, and CSRF protection.
- **Happy Path:**
  1. **Screen: Admin Login** — Admin enters work email + password.
  2. **System:** Validates credentials + IP allowlist/VPN. Prompts for 6-digit **2FA TOTP code**.
  3. **Screen: 2FA Challenge** — Admin enters 6-digit TOTP code.
  4. **System:** Verifies TOTP, issues short-lived Admin session (`30-min` idle timeout), loads role-scoped navigation, writes `ADMIN_LOGIN_SUCCESS` to **Audit Log (D.8)**, and alerts Super Admin if login originates from a new IP/device.
- **Failure & Edge Cases:**
  - *Wrong password or 2FA x5:* Account locked for 30 minutes; `ADMIN_LOGIN_LOCKED` written to Audit Log and Super Admin alerted (`N-19`).
  - *Session idle >30 min:* Auto-logout with `"Session expired for security. Please log in again."` Any active 15-min queue claims are released immediately.

#### D.2 Manual Verification Review (KYC Queue) `[Proposed, not in PRD]`
- **Entry Point:** Support Admin (or Super Admin) opens **KYC Review Queue**.
- **Preconditions:** Admin authenticated; `User.status == KYC_PENDING_MANUAL`.
- **Happy Path:**
  1. **Screen: KYC Queue** — Lists pending users sorted by oldest first (SLA target: `<24h`; SLA watchdog alerts at `18h` and auto-escalates to Super Admin at `24h`). Admin clicks **Claim Next**.
  2. **System:** Atomically locks record (`SELECT ... FOR UPDATE SKIP LOCKED`) for 15 minutes (`claimed_by = admin_id`, `claim_expires_at = now + 15m`); generates **short-lived pre-signed URLs (60s TTL)** for NID images/selfie; logs `KYC_RECORD_VIEWED` to Audit Log.
  3. **Screen: KYC Review Detail** — Displays NID Front, NID Back, the live-challenge video with extracted still frames, the user-typed Name/NID#/DOB, the submission type (`NEW`, `RESUBMIT`, `STEP_UP`, `MIGRATION`, `DISPUTE`), any silent flags (`DUPLICATE_NID`, `BANNED_NID`, `STEP_UP_HASH_MISMATCH`), and the one-time code issued for the attempt. The viewer is watermarked with the admin ID and downloads are disabled.
  4. Admin completes the **mandatory checklist**: (a) the card looks like a genuine Bangladeshi NID (print quality, hologram/security features, no overlays or tampering); (b) the physical card in the video is the same card as the photos; (c) the face in the video matches the card photo; (d) the spoken one-time code matches; (e) typed Name/NID#/DOB match the card (admin corrects typos; the **admin-confirmed** values are canonical); (f) age `>= 18`; (g) for 17-digit NIDs the first 4 digits equal the birth year. On Approve the system computes `nid_hash` from the **admin-confirmed** number and re-runs the duplicate/banned check: a banned match blocks approval and escalates to Super Admin; a duplicate with another active account blocks approval and the submission is rejected with reason `NID_UNAVAILABLE` (generic user message).
  5. Admin selects **Approve** -> `User.status = VERIFIED`, `verified_at = now_utc`.
  6. **Exit State:** Record leaves queue; `KYC_APPROVED` written to Audit Log; User receives Push + SMS (`N-02`, deep-links to Flow A.4).
- **Decision Points & Branches:**
  - *Reject (Blurry / Mismatch / Expired NID):* Admin selects structured rejection reason. `User.status = UNVERIFIED`; User receives Push + SMS (`N-03`) with reason and **Retry Verification** link.
  - *Suspected Fake/Tampered NID or Banned-NID Match:* Support Admin clicks **Escalate to Super Admin** (Super Admin can execute permanent NID ban via Flow D.5).
  - *Request Recapture:* If the images are unreadable or the video is incomplete, the admin sends the user a recapture request with specific guidance. The user has 7 days and up to 2 recaptures per submission; this does not count as a rejection.
  - *Suspected Forgery:* If the card appears tampered or counterfeit, the admin selects `SUSPECTED_FORGERY`. The case escalates to Super Admin (possible ban via D.5), counts as 3 rejections, and raises a fraud signal. Because there is no automated NID lookup, the admin checklist, second-review sampling and community reports are the only defenses against forged IDs.
  - *Recusal & QA:* The queue never offers an admin their own or an NID-hash-linked account. Approved records are randomly sampled (>= 5%) into a second-review queue handled by a different admin; a disagreement triggers Super Admin review and counts toward the approving admin's anomaly score.
  - *Stale claim conflict:* If 15-min lock expired and another admin resolved the item, submission returns `409 CLAIM_EXPIRED_OR_RESOLVED` and displays `"This case was already closed or reassigned. Returning to queue."`

```
[KYC Queue (KYC_PENDING_MANUAL)] ──► [Atomic Claim (15m) + 60s Pre-Signed URLs + Log PII View]
                                           │
                    ┌──────────────────────┼──────────────────────┐
                    ▼                      ▼                      ▼
                [Approve]          [Reject (Reason)]      [Suspect Fraud]
                    │                      │                      │
                    ▼                      ▼                      ▼
              [VERIFIED]             [UNVERIFIED]        [Escalate to D.5]
         (Notify: Push+SMS N-02)  (Notify + Retry N-03)   (Super Admin Ban)
```

#### D.3 Listing Moderation `[Proposed, not in PRD]`
- **Entry Point:** Support Admin opens **Listing Moderation Queue**.
- **Preconditions:** Admin authenticated; `Listing.status == FLAGGED_REVIEW`. Admins have **Approve / Remove** permissions only (cannot edit listing content).
- **Happy Path:**
  1. **Screen: Moderation Queue** — Shows flagged listings with trigger reason (e.g., `"Suspected stolen keyword"`, `"Automated check unavailable"`). Admin atomically claims next item (15-min lock; `409` on stale submit).
  2. **Screen: Listing Review** — Shows all photos, title, description, price, seller's verification status/date (no raw NID images), and prior strikes.
  3. Admin decides:
     - **Approve:** `Listing.status = ACTIVE` -> Seller notified (`N-15`).
     - **Remove:** Admin selects reason -> **ACID + Outbox:** `Listing.status = REMOVED_BY_ADMIN`, linked chats transition to `READ_ONLY_LISTING_CLOSED` (`N-09`), Seller notified with reason & Appeal link (`N-07`).
     - **Remove + Warn/Suspend Seller:** Issues strike (`N-17`) or transitions to Flow D.5.
  4. **Exit State:** Written to Audit Log (`LISTING_APPROVED` or `LISTING_REMOVED`).

#### D.4 Report Handling with Priority Levels `[Proposed, not in PRD]`
- **Entry Point:** Support Admin opens **Reports Queue**.
- **Preconditions:** Admin authenticated; `ModerationCase.status == OPEN`.
- **Priority Tiers & SLA Watchdog:**
  - **HIGH (SLA < 2h; watchdog alert at 90m, auto-escalate to Super Admin at 2h):** Advance-payment scam, suspected stolen goods, fake NID/account, harassment/threats.
  - **MEDIUM (SLA < 12h; alert at 9h):** Misleading listing, wrong category/price manipulation, no-show.
  - **LOW (SLA < 24h; alert at 18h):** Spam, duplicate ad.
- **Happy Path:**
  1. **Screen: Reports Queue** — Grouped by **reported user** (multiple reports on any of their listings/chats appear as one Moderation Case with reporter count and per-listing sub-items), sorted by Priority (`HIGH` -> `MEDIUM` -> `LOW`) then age. Admin atomically claims case (`IN_REVIEW`, 15-min lock; `409` on stale submit).
  2. **Screen: Report Investigation** — Displays all grouped reporter notes, reported listing, relevant chat transcript snippet (only the reported thread, opened via an explicit **View Chat** action that writes a `CHAT_VIEWED` audit entry), and reported user's history (past reports, strikes, verified status/date — **raw NID photos hidden from Support Admin**).
  3. Admin selects outcome:
     - **No Violation:** `status = DISMISSED`; all grouped reporters notified (`N-10` — dismissed wording).
     - **Remove Listing / Issue Warning:** `status = ACTION_TAKEN`; `Listing.status = REMOVED_BY_ADMIN` (`N-07`); strike added & warning sent (`N-17`); all grouped reporters notified (`N-10` — action-taken wording).
     - **Temporary Suspension:** `status = ACTION_TAKEN`; triggers Flow D.5 (Suspend).
     - **Recommend Permanent NID Ban:** `status = ESCALATED_SUPER_ADMIN`; routes to Super Admin queue (Flow D.5).
  4. **Exit State:** Audit Log updated.

#### D.4a Strike Ladder `[Proposed, not in PRD]`
| Strike Count (rolling 12 months) | Automatic / Required Action |
| :--- | :--- |
| 1 | Warning (`N-17`); violating listing removed. |
| 2 | Warning + 7-day suspension recommended (admin may override with reason). |
| 3 | 14-30 day suspension (Flow D.5). |
| 4+ | Mandatory escalation to Super Admin for permanent-ban review. |
- Severe categories (confirmed advance-payment scam, stolen goods, fake/tampered NID) skip the ladder and go directly to Super Admin review. Strikes decay after 12 months of clean activity. Strike history survives account deletion per the Flow A.6 retention rule.

#### D.5 Temporary Suspension, Auto-Expiry & Permanent NID-Level Ban `[Proposed, not in PRD]`
- **Entry Point:** From Report Handling (D.4), Listing Moderation (D.3), KYC Review (D.2), or Fraud Dashboard (D.7).
- **Preconditions:** Temporary Suspension: Support Admin or Super Admin. Permanent NID-Level Ban: **Super Admin only** (`Idempotency-Key` required).
- **Happy Path (Temporary Suspension — 7, 14, or 30 days):**
  1. Admin selects **Suspend User**, chooses duration (`7d`, `14d`, `30d`), selects policy reason, and adds internal note.
  2. **System (Single ACID Transaction + Outbox):**
     - Sets `User.status = SUSPENDED`, `suspended_until = now_utc + duration`, records `issued_by_admin_id`.
     - Sets all seller's `ACTIVE` listings to `HIDDEN_SUSPENSION`.
     - Sets active `ChatThread`s to `LOCKED_MODERATION`.
     - Outbox publishes: Redis session revocation + immediate WebSocket disconnect + `N-09` (counterparties) + `N-11` Push/SMS to suspended user.
  3. **Automated Suspension Expiry Job (Scheduled UTC Cron):**
     - Queries `User` where `status == SUSPENDED` AND `now_utc >= suspended_until`.
     - Inside ACID transaction: sets `User.status = VERIFIED`; restores `HIDDEN_SUSPENSION` listings to `ACTIVE` where `expires_at > now_utc` (and sets to `EXPIRED` where `expires_at <= now_utc`); unlocks `LOCKED_MODERATION` chats whose listing is `ACTIVE` and unblocked; sends `N-18` Push + SMS.
- **Happy Path (Permanent NID-Level Ban — Super Admin Only):**
  1. Super Admin reviews escalated case (may inspect raw NID/selfie with `KYC_RECORD_VIEWED` audit log) and clicks **Propose Permanent NID Ban**. A *different* Super Admin must **Approve** within 24h (four-eyes; proposer != approver) before the execution step runs; otherwise the proposal expires and the case returns to the queue.
  2. **Screen: Ban Confirmation** — Super Admin enters mandatory justification and re-confirms.
  3. **System (Single ACID Transaction + Outbox):**
     - Sets `User.status = BANNED`.
     - Inserts `User.nid_hash` (HMAC) into `banned_nid_hashes`.
     - Sets all `ACTIVE`/`HIDDEN_SUSPENSION` listings to `REMOVED_BY_ADMIN`.
     - Sets all `ChatThread`s to `LOCKED_MODERATION`.
     - Outbox publishes: Redis session revocation + immediate WebSocket disconnect + `N-09` (counterparties) + `N-12` SMS to banned user + `USER_NID_BANNED` Audit Log.

#### D.6 Appeals Handling (Suspensions, NID Bans & Listing Removals) `[Proposed, not in PRD]`
- **Entry Point:**
  - *User side:* `VERIFIED` user (on a `REMOVED_BY_ADMIN` listing, or disputing a buyer-confirmed fee invoice within 7 days), `SUSPENDED` user (read-only session), or `BANNED` user (restricted appeal-only session token) taps **Submit Appeal** (`1` appeal per enforcement action, filed within **90 days** of the action, max `1000` chars + optional evidence: max `3` files, `JPEG/PNG/PDF`, `<= 5MB` each, server-side malware-scanned & EXIF-stripped).
  - *Admin side:* Admin opens **Appeals Queue**.
- **Segregation of Duties Enforcement:** Server filters queue so `appeal.reviewer_admin_id != enforcement.issued_by_admin_id`. Support Admin handles L1 Suspension & Listing-Removal appeals (issued by another admin); **Super Admin** handles all Permanent NID Ban appeals and disputed escalations.
- **Happy Path:**
  1. Admin atomically claims appeal (`15m` lock) and reviews original enforcement action, audit trail, chat/listing evidence (and raw NID evidence if Super Admin on a fraud ban — retained 90 days for appeal window), plus user's appeal statement/attachments.
  2. **Decision (ACID Transaction + Outbox):**
     - **Uphold Enforcement:** Appeal closed as `REJECTED`; user notified (`N-13`).
     - **Overturn Enforcement:**
       - *Listing Removal:* `Listing.status` restored to `ACTIVE` (if `expires_at > now_utc`) else `EXPIRED`; linked chats reopened if `ACTIVE`.
       - *Suspension:* `User.status = VERIFIED`; `HIDDEN_SUSPENSION` listings restored (`ACTIVE` if not expired, else `EXPIRED`); chats unlocked.
       - *Permanent NID Ban (Super Admin only; a second Super Admin must co-approve):* `User.status = VERIFIED`; `nid_hash` removed from `banned_nid_hashes`.
       - User notified (`N-13`).
  3. **Exit State:** Decision written to Audit Log (`APPEAL_REJECTED` or `APPEAL_APPROVED`).

#### D.7 Monitoring Dashboard & Fraud Signals `[Proposed, not in PRD]`
- **Entry Point:** Admin opens **Monitoring & Fraud Dashboard**.
- **Preconditions:** Support Admin (read-only) or Super Admin (full).
- **Key Signals Displayed:**
  - **Queue Health & SLA Watchdog:** Pending KYC count & oldest wait time (`75%` warning / `100%` breach); Open `HIGH`/`MEDIUM`/`LOW` Moderation Cases vs. SLA.
  - **Automated Fraud Alerts:**
    - Re-registration attempts matching `banned_nid_hashes`.
    - Burst chat / advance-payment keyword spikes (`"bKash advance"`, `"Nagad booking"`).
    - Multiple accounts sharing same device fingerprint / IP subnet.
    - High report velocity (grouped cases) against a single user or listing.
- **Action:** Admin clicks any alert to jump directly to D.3 / D.4 / D.5.

#### D.8 Audit Logging `[Proposed, not in PRD]`
- **Entry Point:** Super Admin opens **Audit Logs** (Support Admin sees only their own action history).
- **Preconditions:** Automated on every admin action; append-only immutable storage (no edit/delete).
- **Logged Fields:** `log_id`, `timestamp_utc`, `admin_id`, `admin_role`, `action_type` (`ADMIN_LOGIN_SUCCESS`, `ADMIN_LOGIN_LOCKED`, `KYC_RECORD_VIEWED`, `KYC_APPROVED`, `KYC_REJECTED`, `LISTING_APPROVED`, `LISTING_REMOVED`, `USER_WARNED`, `USER_SUSPENDED`, `USER_NID_BANNED`, `APPEAL_DECIDED`, `ADMIN_ROLE_UPDATED`), `target_type`, `target_id`, `reason_code`, `ip_address`.
- **Happy Path:** Super Admin filters logs by Admin, Action Type, Target ID, or UTC Date Range, and exports CSV for compliance/dispute audits.

#### D.9 Admin Lifecycle Management & 2FA Reset `[Proposed, not in PRD]`
- **Entry Point:** Super Admin opens **Admin Management**.
- **Preconditions:** `role == SUPER_ADMIN`.
- **Happy Path:**
  - **Provision Admin:** Super Admin invites work email, assigns role (`SUPPORT_ADMIN` or `SUPER_ADMIN`); invitee must enroll TOTP 2FA on first login before accessing any queue.
  - **Deactivate Admin:** Super Admin deactivates admin -> immediate session/cookie revocation via Redis, active 15-min queue claims released immediately, logged as `ADMIN_DEACTIVATED`.
  - **Lost 2FA Device Reset:** Requires Super Admin verification (or dual-Super-Admin approval for resetting another Super Admin), forces TOTP re-enrollment, revokes active sessions, logged as `ADMIN_2FA_RESET`.

---

#### D.10 Law-Enforcement & Identity Disclosure Requests `[Proposed, not in PRD]`
- **Entry Point:** Super Admin opens **Legal Requests**. Requests arrive through a designated legal contact (email/portal) with a GD/case number and a written order or authority letter. Users cannot request another user's identity directly through the app.
- **Preconditions:** Super Admin; legal/compliance sign-off recorded; the request names a specific user, listing or chat.
- **Happy Path:**
  1. Super Admin logs the request (`legal_requests`: requester, authority, case reference, scope, received time).
  2. A second Super Admin plus the legal reviewer approve the scope (four-eyes).
  3. **System:** Assembles only the approved data (verified name, NID reference, phone, listing and chat excerpts) into an encrypted export with a watermark and expiry; every field access writes a `LEGAL_DISCLOSURE` audit entry.
  4. Export is delivered through the agreed secure channel; the request is closed with a disclosure receipt.
- **Failure & Edge Cases:** Incomplete or unverifiable authority -> `REJECTED` with reason; emergency (imminent harm) requests may use a documented expedited path with after-the-fact review; the affected user is notified only if the law and the order permit it.

#### D.11 NID Disputes, Recycled-SIM Reset & Phone Migration `[Proposed, not in PRD]`
- **Entry Point:** Admin opens **Identity Disputes** (cases from Flow A.8, A.7 `POSSIBLE_TAKEOVER`, the recycled-SIM link on the banned screen, and the lost-old-SIM option in A.5).
- **Happy Path (Recycled-SIM Reset):**
  1. The new number owner proves control (OTP) and completes live selfie + NID capture (A.3 rules).
  2. If the NID is clean and differs from the previous holder's NID hash, a Super Admin approves **releasing the phone number** from the old account (`phone_released_at` is set so the unique index frees it). The old account stays `BANNED`/restricted by its NID hash.
  3. The new owner continues as a normal new user in `VERIFIED` after standard KYC.
- **Happy Path (Lost-Old-SIM Migration):** The user completes OTP on the new number plus live selfie matched to their stored KYC reference (manual review if 65%-84%). On approval the existing `User` record is re-bound to the new phone; **no second account is created**, so the duplicate-NID check is not triggered. The old number is released and all sessions/trusted devices are revoked.
- **Happy Path (NID Dispute):** See A.8. Super Admin decisions require a second Super Admin when they remove an NID from the ban list.
- **Audit:** Every outcome writes `NID_DISPUTE_DECIDED`, `PHONE_RELEASED` or `PHONE_MIGRATED`.

---

## 7. Cross-Role Interaction Map

### Scenario 1: Buyer Reports Advance-Payment Scam -> Admin Action -> Outcome
```
[Buyer]                   [System]                  [Support Admin]         [Super Admin]           [Seller]
   │                         │                             │                      │                    │
   ├─(1) Report Scam in Chat►│                             │                      │                    │
   │                         ├─(2) Group into HIGH Case───►│                      │                    │
   │                         │                             ├─(3) Atomic Claim     │                    │
   │                         │                             ├─(4) Escalate Ban────►│                    │
   │                         │                             │                      ├─(5) NID Ban (ACID)►│
   │                         │◄─(6) Lock Chat, Remove Ads, HMAC Ban, Kill Socket──┤                    │
   │◄─(7) N-09 & N-10───────┤                                                     │                    │
   │      (Action Taken)     ├─(8) N-12 SMS: Account Permanently Banned + Appeal Link─────────────────►│
```

### Scenario 2: Unverified User Tries to Post Ad -> Manual KYC Fallback -> Publish
```
[User (UNVERIFIED)]       [System]                  [Support Admin]
   │                         │                             │
   ├─(1) Tap "Post Ad"──────►│                             │
   │                         ├─(2) Gate: Flow A.3          │
   │◄─(3) NID + Selfie───────┤                             │
   │                         ├─(4) Submit KYC package     │
   │                         ├─(5) Set KYC_PENDING_MANUAL─►│
   │                         │                             ├─(6) Atomic Claim + Approve
   │◄─(7) N-02 Push+SMS──────┤◄────────────────────────────┤
   │                         │
   ├─(8) Tap Notification───►├─(9) Flow A.4 -> Open Post Ad Form (Flow C.1)
```

---

## 8. Notification Matrix

| ID | Trigger | Recipient | Channel | Message Intent |
| :--- | :--- | :--- | :--- | :--- |
| **N-01** | OTP requested | User | SMS | Deliver 6-digit login code (3-min UTC expiry). |
| **N-02** | KYC Approved by Support Admin | User | Push + SMS + In-App | Confirm Verified Badge is active; deep-link to resume intended action. |
| **N-03** | KYC Rejected or Recapture Requested by Support Admin | User | Push + SMS + In-App | State specific rejection reason and invite retry. |
| **N-04** | KYC Queued for Manual Review `[Proposed]` | User | In-App + Push | Inform user review is in progress (within 24h). |
| **N-05** | Listing Published (`ACTIVE`) | Seller | In-App + Push | Confirm ad is live with Verified Badge. |
| **N-06** | Listing Expiring Soon (Day 27) / Expired (Day 30) `[Proposed]` | Seller | Push + In-App | Prompt seller to renew ad for another 30 days. |
| **N-07** | Listing Flagged / Removed by Admin `[Proposed]` | Seller | Push + In-App | State moderation reason, policy guidance, and Appeal link. |
| **N-08** | New Chat Message Received | Buyer / Seller | Push + In-App | Alert recipient with sender name & listing title (suppressed if thread active). |
| **N-09** | Listing Closed or Counterparty Restricted Mid-Chat | Buyer / Seller | In-App Banner + Push | State exact lock reason (`Sold`, `Expired`, `Deleted`, `Removed`, or `Account Restricted`). |
| **N-10** | Report Resolved `[Proposed]` | All Grouped Reporters | Push + In-App | Distinct intent: `"Action was taken on your report"` (`ACTION_TAKEN`) vs. `"We reviewed your report and found no violation"` (`DISMISSED`), without leaking PII. |
| **N-11** | Account Suspended `[Proposed]` | User | Push + SMS + In-App | State suspension duration, reason, and Appeal link. |
| **N-12** | Permanent NID Ban Issued `[Proposed]` | User | SMS | State permanent ban reason and Appeal link. |
| **N-13** | Appeal Decided `[Proposed]` | User | Push + SMS + In-App | Inform user whether enforcement (suspension/ban/listing removal) was overturned or upheld. |
| **N-14** | HIGH Report / Re-registration Alert / SLA 75%-100% Watchdog `[Proposed]` | On-Duty Admins / Super Admin | Admin Dashboard + Email/Slack | Alert admin team to meet or escalate SLA breaches. |
| **N-15** | `FLAGGED_REVIEW` Listing Approved `[Proposed]` | Seller | Push + In-App | Inform seller their reviewed listing is now live. |
| **N-16** | Listing `REJECTED` by Automated Checks `[Proposed]` | Seller | In-App + Push | State specific check failure and prompt Edit & Resubmit (up to 2 retries). |
| **N-17** | Policy Warning / Strike Issued `[Proposed]` | User | Push + In-App | State violation reason and current strike warning. |
| **N-18** | Suspension Auto-Expired / Account Reinstated `[Proposed]` | User | Push + SMS + In-App | Confirm account is `VERIFIED` again and eligible ads/chats are restored. |
| **N-19** | `ADMIN_LOGIN_LOCKED` / New-IP Admin Login `[Proposed]` | Super Admin | Email + Slack | Alert Super Admin of potential admin credential brute-force or unauthorized access. |
| **N-20** | Listing edited after chats exist `[Proposed]` | Chat counterparties | In-App + Push | Tell buyers the price/description/photos changed so they re-check before meeting. |
| **N-21** | New device trusted / step-up completed or failed `[Proposed]` | User (other trusted devices + SMS) | Push + SMS | Security alert: a new device was verified; tap `Not me` to lock the account. |
| **N-22** | NID dispute received / decided `[Proposed]` | Claimant | SMS + In-App | Acknowledge the dispute, then state the outcome without revealing other users' data. |
| **N-23** | Strike ladder threshold reached `[Proposed]` | User | Push + In-App | Explain the current strike count and the next consequence. |
| **N-24** | Flat seller fee invoice issued / 48h reminder / overdue (`OVERDUE`) | Seller | Push + In-App + SMS (on overdue) | Show flat fee amount (BDT), 7-day due date, and payment link; warn that posting/renewals pause if overdue. |
| **N-25** | Listing deleted/expired after two-sided chat `[Proposed]` | Buyers in those chats | Push + In-App | Ask `"Did you buy [Title]?"` with Yes / No (expires in 7 days). |
| **N-26** | Buyer confirmed a sale `[Proposed]` | Seller | Push + In-App | Tell the seller a buyer confirmed the sale, show the invoice, and explain the 7-day dispute option. |

### Notification Delivery Rules
- **Persistent In-App Inbox:** All non-OTP notifications are stored in an **In-App Notifications Inbox** (90-day retention) with unread badges so users with OS push disabled never miss critical updates.
- **Chat Push Suppression & Batching:** Suppress `N-08` push if recipient currently has that chat thread open in foreground; collapse rapid consecutive messages per thread.
- **SMS Cost & Language Budgeting:** Respect user language preference (English / Bangla) and keep transactional SMS concise (`<= 160` chars GSM-7 English; `<= 2` Unicode segments in Bangla).

---

## 9. Abuse & Fraud Scenarios & Defenses

| Fraud Scenario | How Attackers Attempt It | How Flows Defend Against It |
| :--- | :--- | :--- |
| **Advance-Payment Scams** | Seller asks buyer in chat to send bKash/Nagad booking money before meetup, then disappears. | 1) Seller is NID + selfie verified (real identity traceable).<br>2) Persistent safety banner in Chat (B.3) warns against advance payments & external links.<br>3) Keyword detection flags `"advance"` / `"booking"` phrases to Fraud Dashboard (D.7).<br>4) Buyer files **HIGH** priority report (B.4 -> grouped case D.4) -> fast ACID NID ban + instant WebSocket kill (D.5). |
| **Stolen Goods** | Thief tries to offload a stolen smartphone/laptop anonymously. | 1) No anonymous posting; thief must pass NID + live selfie (A.3), creating a deterrent.<br>2) Automated checks flag keywords like `"iCloud locked"` for Admin review (C.1 -> D.3).<br>3) Buyers/owners report suspected stolen goods as **HIGH** priority (B.4 -> D.4). |
| **Fake Accounts & Catfishing** | Bad actor buys disposable SIMs or uses stolen NID photos. | 1) Disposable SIMs fail at the NID + **live liveness selfie** gate (A.3; gallery upload blocked) — static photos and replayed videos fail the manual live-challenge check (physical card beside the face, head turn, spoken one-time code).<br>2) One-person-one-account via deterministic KMS-keyed HMAC `nid_hash` uniqueness check prevents multi-accounting. |
| **Re-Registration After Ban** | Banned scammer gets a new SIM card and signs up again. | 1) At Verification Gate (A.3), `HMAC(pepper, NID)` is checked against `banned_nid_hashes`.<br>2) A match is silently flagged `BANNED_NID` on the submission, raises a **Re-registration Attempt** alert (D.7), and Super Admin bans the new account after confirming from the images (approval is blocked meanwhile). |
| **OTP SMS Pumping** | Attacker scripts mass OTP requests to random `+880` numbers to drain SMS credits. | Multi-layer rate limits (per-phone, per-IP, per-device) + CAPTCHA / Play Integrity attestation (Flow A.1). |
| **Recycled-SIM Account Takeover** | New owner of a recycled number logs in with OTP and inherits a verified identity. | Manual re-verification step-up (A.7); `POSSIBLE_TAKEOVER` hides listings; reset path D.11. |
| **NID Identity Theft** | Fraudster registers with a victim's NID, locking the real owner out. | Manual live-challenge review of the card and the person (A.3); NID misuse dispute (A.8/D.11) with fraudulent binding removed. |
| **Stolen Photos / Stolen Devices** | Scammer copies another seller's photos or lists a reported-stolen phone. | Cross-seller pHash and IMEI hash checks (C.1), reported-stolen IMEI list, `FLAGGED_REVIEW` HIGH case. |
| **Bait-and-Switch Edits** | Seller changes item/price after buyers start chatting. | Field locks once chats exist, immutable `listing_revisions`, `N-20` notice, listing snapshot in chat (C.2). |
| **Insider Fraud** | A bribed admin approves fake KYC or unbans a scammer. | 5% second-review sampling, anomaly alerts, recusal, four-eyes for bans and overturns, immutable audit incl. `CHAT_VIEWED` (D.2/D.5/D.8). |
| **Delete-to-Reset** | Suspended or striked user deletes and re-registers. | Deletion guard and 12-month enforcement retention keyed to `nid_hash` (A.6). |
| **Forged or Borrowed NID (no EC lookup)** | Attacker submits an edited card, a stranger's card, or a look-alike relative's card. | Mandatory admin checklist with live video (physical card, head turn, spoken code); 17-digit year/DOB consistency rule; HMAC duplicate/banned checks; 5% second-review sampling and per-admin anomaly alerts; `SUSPECTED_FORGERY` escalation and ban. **Residual risk:** forged IDs that look genuine to a human can pass until Porichoy is added. |

---

## 10. Privacy, Security & System Reliability

- **Explicit Consent:** Flow A.3 requires explicit user consent before capturing NID images or biometric selfie data.
- **Deterministic Keyed NID Hashing:** Raw NID numbers are never stored in plaintext for lookups. A **keyed HMAC-SHA256** (`HMAC(server_pepper, normalized_nid)`) with the pepper stored in KMS/HSM (with key-version tagging for rotation) powers duplicate-NID and banned-NID lookups.
- **Aligned Data Retention:** KYC files are encrypted at rest. The NID back and the live-challenge video are purged **30 days after approval** (covering the 14-day second-review window) and **7 days after rejection**. For approved users a minimal **evidence pack** (NID front + one still frame from the video) is retained encrypted until the account is deleted (immediately, unless a case, appeal or dispute is open) or, after a ban, until 90 days after the appeal window closes; it exists only to resolve NID disputes and ban appeals and is never used for step-ups (which re-run manual KYC and compare `nid_hash`). Typed NID/name/DOB fields on a submission are nulled when that submission's files are purged; fraud/ban evidence images are retained `90` days to cover the Appeal window (Flow D.6) before scheduled purge.
- **Image Privacy & Upload Safety:** Server-side magic-byte MIME validation, sandboxed image decoding, **mandatory EXIF metadata stripping (removes GPS coordinates)** on all listing and appeal photos, and 24h auto-purge for unlinked `temp` uploads.
- **Encryption & Session Security:** TLS 1.2+ everywhere; short-lived JWT access tokens (`5–10m`) paired with Redis revocation cache and immediate WebSocket force-disconnect on Suspension/Ban/Logout. Local 30-min KYC drafts live strictly in encrypted app-private sandbox storage (never OS gallery/cloud backup).
- **Admin Hardening & PII Logging:** Production Admin Portal requires HTTPS/HSTS, HttpOnly/SameSite cookies + CSRF tokens, IP allowlist/VPN, and TOTP 2FA. Every KYC image view uses 60s pre-signed URLs and writes an immutable `KYC_RECORD_VIEWED` audit record.
- **Atomicity, Idempotency & Timezones:** Multi-entity mutations (NID Ban, Suspension, Mark Sold, Delete Account) execute inside **ACID DB transactions + Outbox pattern**. All state-mutating POST endpoints require `Idempotency-Key` headers (5m TTL). System timestamps run in **UTC**; `Asia/Dhaka` (`UTC+6`) governs display dates and 18+ birthday boundaries.

---

### 10.1 Compliance, Residency & Consent (Revision 2) `[Proposed, not in PRD]`
- **Data Residency (Decided):** NID images, selfies, face templates and appeal evidence are stored on **Google Cloud** (private bucket with customer-managed encryption keys in a dedicated project). Google Cloud has no Bangladesh region, so this is cross-border storage; the recommended region (`asia-south1`, Mumbai) is documented in Architecture Section 12.2 and must be confirmed by the owner, and counsel should still confirm lawful basis, user disclosure and any notification duties. The KYC store stays separately deployable so it can be relocated if rules change.
- **Legal Basis:** No Porichoy/EC API is integrated in the MVP. Staff viewing NID images and a live video is biometric/ID processing and needs a documented legal basis, explicit consent (see Consent Records) and a staff confidentiality policy. Revisit if Porichoy is added later.
- **Consent Records:** Terms/Privacy acceptance and the KYC biometric consent are stored as versioned, timestamped `consents` records and re-requested on version change.
- **Data Subject Rights:** Users can export their profile/listings/chats and request deletion (A.6); enforcement history may be retained only as stated in A.6.
- **Retention of Failed KYC:** Images from rejected or abandoned KYC attempts are purged within 7 days; manual-review images follow the Section 10 schedule.
- **Chat Privacy:** Users are told in the Terms that messages are scanned for scam keywords and may be reviewed by admins only when reported. Messages are retained 12 months after the thread's last message and then expire automatically; threads attached to an open report, case, appeal or legal request are held until it closes plus 90 days; after account deletion the thread stays visible to the other party with the sender shown as `Deleted user` until it expires.
- **Public Data Minimization:** Anonymous visitors see only first name, verified badge and area; rate limits and bot detection protect public listing endpoints from scraping.
- **KYC Workload Guard:** Submissions are capped (A.3) to bound reviewer workload; reviewer minutes per verification and queue age are tracked as KPIs. Reviewer labor and storage costs are funded via the **flat fee per sold ad** (Flow C.2; Section 11 #12).

---

## 11. Open Questions & Assumptions

1. **NID Verification Source (Decided):** Fully **manual review**. No Porichoy/EC integration and no third-party e-KYC vendor, because API calls cost money. The `KycProvider` interface stays so Porichoy or a vendor can be added later without changing the flows.
2. **Admin SLAs `[Proposed, not in PRD]`:** *Assumed targets:* Manual KYC < 24h; HIGH reports < 2h; MEDIUM < 12h; LOW < 24h; Appeals < 48h (watchdog alert at 75%, auto-escalate at 100%). Needs ops confirmation.
3. **Listing TTL & Active Ad Cap `[Proposed, not in PRD]`:** *Assumed:* 30-day listing expiry and max `5 ACTIVE` listings per `VERIFIED` user. Needs confirmation.
4. **Target Platforms & Language:** Launching on Android, Mobile Web, or both? Bilingual Bangla + English on Day 1 or English-first?
5. **Launch Geography:** Specific urban hubs (e.g., Dhaka, Chattogram) or all 64 districts at launch?
6. **KYC Platform (Decided consequence):** There is no automated liveness, document check, face match or OCR service. Reviewers decide from the card images and a live-challenge video (A.3, D.2); optional free on-device OCR only pre-fills fields.
7. **Data Residency (Decided):** Biometric/NID data is stored on Google Cloud. Region and legal sign-off are tracked in Architecture Section 12.
8. **Staffing (Confirmed):** At least 2 active Super Admins and on-call coverage for the 2-hour `HIGH` SLA.
9. **Revenue Model (Decided):** Flat fee per sold ad billed to the seller upon *Mark as Sold* (see #12).
10. **Strike Ladder & Appeal Window (Confirmed):** Thresholds in D.4a and a 90-day appeal window.
11. **KYC Operating Model (Resolved):** All platforms (Android, iOS, web) use the same manual path. Open operating risks to size before launch:
    - **Reviewer capacity:** every new user waits up to 24h. Reviewers needed ~ (daily submissions x minutes per review) / productive minutes per reviewer. Example: 200 submissions x 4 min = 800 min, about 2 full-time reviewers. Hiring and hours must be confirmed.
    - **Conversion risk:** the 24h wait delays a buyer's first message. Mitigation in A.3 is browsing and draft listings while pending; faster SLA targets (e.g., 90% within 4 business hours) are an owner choice.
    - **Forged IDs:** with no EC lookup, convincing forgeries can pass. Consider raising second-review sampling above 5% (e.g., 20%) for the first 90 days.
    - **Future upgrade:** add Porichoy or a vendor when volume or fraud justifies the cost.
12. **Commission Mechanism (Decided — Flat Fee per Sold Ad):** Sellers are billed a flat BDT fee when marking an ad `SOLD`, due within 7 days via local BD payment gateway (SSLCommerz / bKash Merchant). Unpaid overdue invoices pause new postings/renewals; Undo Sold within 24h voids unpaid invoices or grants a 1-ad credit if paid. *Still to confirm (launch blocker):* the exact flat fee in BDT (single rate or per-category rates). The amount is read from configuration (`app_config.flat_fee_bdt`, optional per-category overrides) and `Mark as Sold` is disabled until it is set; any fee shown in samples is illustrative only. Buyer-confirmed sales (Flow C.2) close the main evasion route. Note: buyers who never sell still incur manual KYC labor cost, which must be priced into the flat seller fee.

---

## 12. Out of Scope (MVP)

The following user-facing items are **out of scope** for the initial release to keep the MVP focused on verified-only classifieds:

- **Buyer-to-Seller Item Payments & Escrow:** The platform does not process item payments between buyers and sellers, hold buyer funds, or offer escrow; item transactions happen directly between buyer and seller (cash on meetup or self-arranged transfer). *(Platform-only seller fee invoicing for the flat fee per sold ad is in scope per Flow C.2.)*
- **Platform-Managed Delivery / Logistics:** No built-in courier booking, shipping labels, or delivery tracking.
- **Unverified Posting, Messaging, or Reporting:** No guest mode, anonymous chat, or phone-only verification for interacting with other users.
- **Non-Electronics Categories:** Vehicles, real estate, jobs, clothing, and general household goods are excluded at launch.
- **Bulk / Commercial Storefronts:** No paid dealer accounts, storefront subscriptions, or inventory management tools for shops/resellers.
- **Social Features:** No public comment threads on listings, follower feeds, or community forums.
- **Automated Identity Verification:** No Porichoy/EC API, third-party e-KYC vendor, automated face match, liveness scoring or auto-approval in the MVP; all verification is manual.
- **Automated Price Valuation / AI Diagnostics:** No built-in device health testing or automated buyback pricing.

---

## 13. QA Checklist (Every Branch Covered)

### Shared Flows (A)
- [ ] **A.1:** Valid `+880` number sends OTP (with `Idempotency-Key`); invalid format rejected; SMS gateway failure does not consume quota.
- [ ] **A.1:** Multi-layer anti-SMS-pumping limits enforce per-phone (3/10m, 6/day), per-IP (10/10m), and burst challenge.
- [ ] **A.1:** Expired OTP (>3m UTC) rejected; 5 wrong OTPs lock 15m; `BANNED` account gets restricted appeal-only token + recycled SIM help; `SUSPENDED` gets read-only + appeal scope.
- [ ] **A.2:** Visitor, `UNVERIFIED`, and `SUSPENDED` users can browse/filter read-only; gated actions prompt appropriate modal/flow.
- [ ] **A.3:** Declining consent returns to browse; denied camera permission shows Settings CTA (gallery upload blocked).
- [ ] **A.3:** Bangla digits (`০-৯`) normalize to `0-9`; regex enforces 10/13/17 digits; `18 <= age <= 120` evaluated in `Asia/Dhaka` (`UTC+6`).
- [ ] **A.3 / D.2:** KMS-keyed HMAC flags duplicate and banned NIDs silently at submission and re-checks at approval using the admin-confirmed number; banned matches block approval and alert Super Admin.
- [ ] **A.3:** One-time challenge code expires after 5 minutes; video is 3-5 seconds; draft listings are allowed while pending but publish and chat remain locked.
- [ ] **A.3:** Local 30m draft stored only in encrypted app-private sandbox and wiped on submit/cancel/logout/expiry.
- [ ] **A.4:** Passing KYC returns user to `POST_AD` or `MESSAGE_SELLER:<id>`; handles sold listing gracefully.
- [ ] **A.5:** Settings shows Blocked Users; Unblock reopens chat only if mutual block does not exist; Change Phone re-binds SIM without duplicate-NID error.
- [ ] **A.6:** Logout revokes token in Redis; Delete Account closes ads/chats atomically, revokes sessions, and purges PII (retaining `nid_hash` only if `BANNED`).

### Buyer Flows (B)
- [ ] **B.1:** Filters enforce keyword <=100 chars, `City` before `Area`, `0 <= min_price <= max_price`, Category, and Condition.
- [ ] **B.2:** Message Seller gates unverified/suspended users and blocks mutual/directed blocked pairs.
- [ ] **B.3:** Chat validates 1–1000 trimmed chars, plain-text/XSS-safe rendering, IDOR participant check, `409 LISTING_CLOSED` on race condition, and WebSocket reconnect sync.
- [ ] **B.3:** Chat rate-limit blocks bursts (>10 msg/min); active thread suppresses `N-08` push.
- [ ] **B.4:** Report disabled for `UNVERIFIED` (tooltip shown); `VERIFIED` reports group by `target_id` into one Moderation Case and prevent 24h self-duplicates.
- [ ] **B.4:** Block writes directed `(blocker_id, blocked_id)` silently without notifying blocked user.

### Seller Flows (C)
- [ ] **C.1:** Active listing cap blocks 6th `ACTIVE` ad; category schemas enforce required fields for Smartphones, Laptops, and Electronics; price validated `100–50,00,000 BDT`.
- [ ] **C.1:** Server-side magic-byte photo check, resolution/size check, EXIF GPS stripping, per-photo retry, corrupt-image sandboxing, and 24h temp-upload cleanup.
- [ ] **C.1:** `PENDING_CHECK` 15s timeout + 2 retries fails safe to `FLAGGED_REVIEW`; `REJECTED` notifies (`N-16`) and allows Edit & Resubmit (max 2 retries).
- [ ] **C.2:** Server verifies listing ownership (IDOR); Edit hides ad during re-check; Mark Sold & Delete run ACID + Outbox locking chats (`N-09`); Renew respects 5-ad cap.
- [ ] **C.3:** Seller can report/block abusive or no-show buyers.

### Admin Flows (D) `[Proposed, not in PRD]`
- [ ] **D.1:** Enforces HTTPS/HSTS, IP allowlist/VPN, CSRF, TOTP 2FA, 30m idle logout, 5-fail 30m lock + Super Admin alert (`N-19`).
- [ ] **D.2:** Atomic DB claim (`SKIP LOCKED`), 60s pre-signed URLs, `KYC_RECORD_VIEWED` audit log, `409` on stale claim submit.
- [ ] **D.3:** Admins can Approve (`N-15`) or Remove (`N-07`) only (cannot edit listing content); Support Admin cannot view verified users' raw NID photos.
- [ ] **D.4:** Grouped Moderation Cases sort `HIGH` -> `MEDIUM` -> `LOW`; SLA watchdog alerts at 75% and auto-escalates at 100%; all grouped reporters receive `N-10`.
- [ ] **D.5:** Suspension/NID Ban execute via ACID + Outbox with immediate Redis revocation & WebSocket kill; Auto-Expiry cron reinstates `VERIFIED` (`N-18`) and sets TTL-lapsed hidden ads to `EXPIRED`.
- [ ] **D.6:** Supports Listing-Removal, Suspension, and Ban appeals (max 3 validated evidence files); enforces `reviewer_admin_id != issued_by_admin_id`.
- [ ] **D.7–D.9:** Fraud dashboard surfaces alerts; Audit logs are append-only; Super Admin can provision/deactivate admins (instant revoke) and reset lost 2FA.

---

## 14. QA Checklist Addendum (Revision 2)
- [ ] **A.1:** Terms/Privacy acceptance stores a versioned consent record; an unrecognized device after 30+ days idle (or a risk flag) enters `STEPUP_PENDING`; other new-device logins send `N-21`.
- [ ] **A.3:** Every submission becomes `KYC_PENDING_MANUAL` (no auto-approve); one active submission at a time; 3 rejections per 30 days and a lifetime cap of 6; recapture requests do not count; the user sees the same result whether or not the NID is a duplicate or banned.
- [ ] **A.6:** Deletion is blocked for `SUSPENDED` users and while a case/appeal/proposal is open; enforcement history retained 12 months and restored on re-registration.
- [ ] **A.7:** Step-up pass adds a trusted device and sends `N-21`; failure sets `POSSIBLE_TAKEOVER` and hides listings.
- [ ] **A.8 / D.11:** NID dispute resolves for true owner without leaving their NID banned; recycled-SIM reset releases the phone from the banned row; lost-SIM migration re-binds without creating a second account.
- [ ] **B.4:** Reports aggregate per reported user; bad-faith reports add strikes and eventually restrict the reporter; reports never auto-hide a listing.
- [ ] **C.1:** Slot reservation is atomic (concurrent publishes cannot exceed 5); IMEI Luhn check, hashed storage, cross-seller pHash and stolen-IMEI matches route to `FLAGGED_REVIEW`; relisting after `SOLD`/`DELETED` is allowed.
- [ ] **C.2:** Category/brand/model/IMEI/condition locked after first chat; price/description edits create revisions and send `N-20`; Sold To is optional; Undo Sold works for 24h only.
- [ ] **D.2:** Recusal enforced; 5% second-review sampling works.
- [ ] **D.4 / D.4a:** `CHAT_VIEWED` is logged on every chat open; strike ladder thresholds and decay apply.
- [ ] **D.5 / D.6:** Permanent ban and ban overturn need a second Super Admin; proposals expire after 24h; appeals accepted only within 90 days.
- [ ] **D.10:** Legal requests need documented authority, dual approval and legal sign-off; every disclosed field is audit-logged.
- [ ] **D.2 (Revision 4):** Mandatory checklist must be completed before Approve; Request Recapture and Suspected Forgery paths work; viewer is watermarked and downloads are disabled.
- [ ] **D.2 (Revision 4):** SLA watchdog alerts at 18h and escalates at 24h; NID back and video are purged 30 days after approval and 7 days after rejection; the evidence pack is kept until account closure (or 90 days after the ban appeal window).
- [ ] **A.7 (Revision 4):** Step-up is a manual re-verification; approval requires the admin-confirmed NID hash to equal the account's `nid_hash`; mismatch sets `POSSIBLE_TAKEOVER`.
- [ ] **Compliance (Revision 3):** KYC objects exist only in the Google Cloud private bucket; retention rules (7/30/90 days) purge on schedule; consent record exists before any capture.
- [ ] **C.2 / Billing (Revision 5):** Marking an ad `SOLD` creates one `PENDING` flat-fee invoice (7-day due date) and sends `N-24`; Undo Sold within 24h voids `PENDING` invoice or converts `PAID` invoice into 1-ad fee credit.
- [ ] **C.2 / Billing (Revision 5):** `OVERDUE` invoice blocks new `Post Ad`, `Renew`, and `Delete Account` until paid via gateway webhook (idempotent).
- [ ] **A.1 (Revision 6):** An OTP send failure on both gateways returns an immediate error and does not consume the OTP quota.
- [ ] **C.1 (Revision 6):** Slot count equals the number of listings with `slot_held = true`; `HIDDEN_SUSPENSION` keeps its slot; the daily reconciliation corrects drift; reinstatement without a free slot returns the listing as `EXPIRED`.
- [ ] **C.2 (Revision 6):** Deleting or expiring a listing with two-sided chats sends `N-25` to those buyers; the first `Yes` creates one invoice and sends `N-26`; a seller dispute within 7 days reaches a Support Admin; admin-removed listings never prompt.
- [ ] **Billing (Revision 6):** Invoices have unique sequential numbers and a VAT line; the reconciliation job closes invoices whose webhook was missed; `Mark as Sold` is blocked while `flat_fee_bdt` is unset.
- [ ] **A.8 / D.6 (Revision 6):** Disputes and ban appeals can compare against the retained evidence pack even after the 30-day purge; the pack is deleted on account deletion unless a case is open.
- [ ] **Privacy (Revision 6):** Messages expire 12 months after the last message unless held; typed KYC fields are nulled when their files are purged.
