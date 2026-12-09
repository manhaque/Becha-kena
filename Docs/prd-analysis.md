# PRD Analysis & Business Requirements Audit: Becha-Kena

> **Prepared by:** Senior Product & Business Analyst  
> **Source Reviewed:** [PRD.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/PRD.md) (incorporating [USER_FLOWS.md](file:///c:/Users/hillo/OneDrive/Documents/Becha-Kena/USER_FLOWS.md))  
> **Purpose:** Evaluate completeness, product goals, user types, functional & non-functional requirements, identify gaps/ambiguities, and surface key decisions needed before design and engineering handoff.

---

## 1. Executive Overview & PRD Maturity Assessment

`PRD.md` provides a **strong functional foundation** for an MVP verified-only P2P classifieds platform in Bangladesh. The core value proposition (eliminating anonymity via mandatory NID + live selfie verification for both buyers and sellers) is clearly articulated, and the end-to-end user flows (Sections 4–6, 13) are unusually thorough in covering edge cases, status lifecycles, and abuse defenses.

However, from a **Product & Business Analysis** standpoint, the PRD is **not yet engineering-ready** in four critical areas:
1. **No Measurable Product Goals / KPIs:** Success metrics, conversion targets, and fraud-reduction benchmarks are missing.
2. **Missing Non-Functional Requirements (NFRs):** Performance (especially on 3G/4G and budget Android devices in Bangladesh), availability, localization (Bangla/English), and concrete data retention SLAs are undefined.
3. **Unconfirmed `[Proposed, not in PRD]` Scope:** The entire Admin & Moderation suite (Section 6.D), listing TTL (30 days), and manual KYC fallback are still marked as proposals awaiting sign-off.
4. **Account Lifecycle & Operational Gaps:** Missing user settings (unblock list, phone number change, account/data deletion), listing caps per user (to prevent unmonetized resellers), and category-specific attribute schemas.

---

## 2. Product Goals & Success Metrics Analysis

### Current State in `PRD.md`
`PRD.md` defines qualitative goals ("eliminate anonymity", "fair P2P prices", "deter bad actors"), **but contains zero quantitative product goals or KPIs**.

### Recommended Product Goals & KPIs (Missing — To Be Added)
| Goal Category | Metric / KPI | Why It Matters |
| :--- | :--- | :--- |
| **Trust & Verification** | KYC Completion Rate (% of users who start A.3 and reach `VERIFIED`) | Measures friction of NID + live selfie; high drop-off means UX/OCR/liveness needs tuning. |
| **Verification Speed** | Median Auto-KYC Time & Manual KYC SLA (<24h) | Slow verification kills buyer/seller intent on `MESSAGE_SELLER` and `POST_AD`. |
| **Marketplace Liquidity** | Verified Buyer-to-Seller Chat Initiation Rate & Listing-to-Sold Rate | Validates that verified users actually find items and complete deals. |
| **Safety & Fraud** | Confirmed Scam Reports per 1,000 Active Listings; Repeat-Ban Evasion Rate | Core measure of whether the NID gate fulfills the PRD's primary differentiator. |
| **Moderation Ops** | HIGH-Priority Report Resolution Time (<2h SLA) | Ensures scam/stolen-goods reports are acted on before buyers lose money. |

---

## 3. User Types & Personas Review

### Currently Defined User Types
| User Type | Status in PRD | Analyst Assessment |
| :--- | :--- | :--- |
| **Unauthenticated Visitor** | Defined | Clear; read-only browsing works as an acquisition funnel. |
| **Unverified User (`UNVERIFIED`)** | Defined | Clear; OTP-authenticated, gated before `POST_AD` or `MESSAGE_SELLER`. |
| **Verified User (`VERIFIED`)** | Defined | Single account acts as both Buyer and Seller. Good for P2P simplicity. |
| **Support Admin** | `[Proposed, not in PRD]` | Well-scoped L1 moderation role; needs formal approval. |
| **Super Admin** | `[Proposed, not in PRD]` | Well-scoped L2/escalation role with NID-ban & audit authority. |

### Missing User Type Nuances & Edge Cases
1. **High-Volume Individual / Disguised Reseller:** `PRD.md` Section 12 excludes "Commercial Storefronts," but does not cap how many `ACTIVE` listings a single `VERIFIED` user can hold (e.g., max 3–5 active ads). Without a cap, grey-market shops will use personal NIDs to flood the feed.
2. **Returning / Deactivated Users:** No distinction or flow for a user who voluntarily deletes their account and later wants to re-register with the same NID.
3. **Foreign Nationals / Non-NID Residents:** Excluded implicitly by NID requirement; should be explicitly documented as out of scope for MVP.

---

## 4. Functional Requirements (FR) Audit & Missing Requirements

| ID | Area | Current Coverage in `PRD.md` | Status | Identified Gaps / Missing Requirements |
| :--- | :--- | :--- | :---: | :--- |
| **FR-01** | Auth & OTP | Flow A.1 covers `+880` OTP, rate limits, ban check | **Complete** | Needs decision on phone-number change/re-binding for `VERIFIED` users. |
| **FR-02** | KYC Verification | Flow A.3 covers consent, NID front/back, OCR, liveness, face match, duplicate/banned NID | **Needs Confirmation** | External KYC source (EC API vs. 3rd-party KYC) is undecided; manual fallback needs sign-off. |
| **FR-03** | Discovery & Search | Flow B.1 covers keyword, Category, City/Area, Price, Condition | **Partial** | Missing **Sort options** (Newest, Price Low–High, Price High–Low), **Pagination**, and **Favorites/Saved Listings** (if desired). |
| **FR-04** | Listing Creation & Schema | Flow C.1 covers 2–6 photos, title, price, area, description | **Partial** | Missing exact **per-category attribute schema** (e.g., Smartphones: Brand, Model, Storage, RAM, Box/Charger, Official/Unofficial; Laptops: CPU, RAM, Storage, Screen Size). Missing **max active listings per user**. |
| **FR-05** | Listing Lifecycle | Flow C.2 covers Edit, Sold, Delete, 30-day Expire, Renew | **Partial** | 30-day TTL is `[Proposed]`. Missing automated job spec for expiry notifications (Day 27 warning) and `SUSPENDED` auto-unsuspend cron. |
| **FR-06** | Direct Chat | Flows B.3 & C.3 cover 1:1 chat, safety banner, rate limit, read-only states | **Partial** | Missing **media/photo sharing in chat** rules (can buyers ask for extra device photos in chat, or text-only?). Missing **message retention/unread badge** specs. |
| **FR-07** | Report & Block | Flows B.4 & C.3 cover Report priorities and silent Block | **Partial** | Flow B.4 references `"Unblock in Settings"`, **but no Settings / Blocked Users screen flow exists**. |
| **FR-08** | User Profile & Settings | Not in PRD | **Missing** | Missing: View own Verified Profile, Edit Display Name/Area, Blocked Users list, Change Phone Number, **Delete Account / Data Erasure** flow. |
| **FR-09** | Admin & Moderation | Section 6.D covers Login+2FA, KYC, Listings, Reports, Bans, Appeals, Dashboard, Audit | **Proposed** | Entire Section D is `[Proposed, not in PRD]` and requires formal approval + SLA sign-off. |
| **FR-10** | Analytics & Telemetry | Not in PRD | **Missing** | Missing event tracking requirements (funnel drop-off at OTP, Consent, NID capture, Liveness, Post Ad, Message Seller). |

---

## 5. Non-Functional Requirements (NFR) Audit

`PRD.md` currently addresses **Security & Privacy** (Section 10), but omits all other Non-Functional Requirements. The following NFRs should be defined before architecture design:

| NFR Category | Missing Specification / Recommended Baseline |
| :--- | :--- |
| **Performance & Latency** | - Feed/Search API response: `< 500ms` (p95)<br>- Chat message delivery (WebSocket): `< 1s`<br>- Client-side image compression before upload (crucial for Bangladesh 3G/4G networks and data cost). |
| **Availability & Resilience** | - Core marketplace & chat uptime: `99.9%`<br>- Circuit breaker / graceful degradation if external EC/KYC API is down (already modeled as `KYC_PENDING_MANUAL` fallback in Flow A.3). |
| **Scalability** | - Support concurrent WebSocket chat connections and image CDN caching for listing thumbnails. |
| **Localization & Language** | - **Bilingual UI (Bangla + English):** Not specified whether MVP launches in English-only, Bangla-only, or bilingual toggle. Note: NID cards may contain Bangla/English text — OCR must handle both or Smart Card English fields. |
| **Device & Platform Support** | - Target platforms not stated (Android app + Mobile Web? iOS? Web-first?). In Bangladesh, Android dominates; low-end devices (2–3GB RAM) need lightweight camera/OCR handling. |
| **Data Retention & Compliance** | - Exact retention period for NID images, chat transcripts (needed for scam disputes), and immutable audit logs (e.g., 1–3 years) is currently unspecified. |
| **Accessibility** | - Clear contrast, readable Bangla/English typography, and accessible labels on camera capture overlays. |

---

## 6. Internal Inconsistencies & Subtle Edge Cases Found in `PRD.md`

A detailed cross-check of `PRD.md` Sections 4–13 uncovered five logical gaps that engineering will hit if left unresolved:

1. **Missing `REJECTED` Row in Listing Status Table (Section 5.2):** `PENDING_CHECK` transitions to `REJECTED` (and Flow C.1 shows `REJECTED + Reason Shown`), but `REJECTED` is not defined in the Section 5.2 status table—nor is it stated whether the seller can edit and resubmit a `REJECTED` listing or must create a new one.
2. **Recycled Telecom SIM Numbers vs. Phone-Level Ban (Flow A.1 vs. Flow D.5):** Flow A.1 blocks login if the phone number belongs to a `BANNED` account. In Bangladesh, telecom operators recycle inactive mobile numbers. If a banned scammer abandons a SIM and an innocent user later buys that recycled number, they would be permanently locked out unless phone-level bans expire or re-verification with a clean NID overrides an abandoned banned phone.
3. **Suspension Expiry vs. Listing TTL Conflict (Flow C.2 & Flow D.5):** When a 7/14/30-day suspension expires (automated job needed—currently unspecified), `HIDDEN_SUSPENSION` listings are restored to `ACTIVE`. However, if a listing's 30-day `expires_at` passed *during* the suspension, it should transition to `EXPIRED` rather than `ACTIVE`.
4. **NID Image Retention vs. Ban Appeals (Flow D.2, Flow D.6, Section 10):** Section 10 recommends minimal retention/purging of NID images, while Flow D.6 expects Super Admins to review original evidence during permanent-ban appeals. Retention timelines must be explicitly aligned (e.g., purge auto-verified NID images within 7–30 days, but retain evidence for open/appealable fraud cases for 90 days).
5. **Undefined Launch Geography & Taxonomy (Section 1 & Flow B.1):** Section 1 mentions *"starting with major urban hubs and city/area-level filtering"*, but does not specify whether the MVP location dropdown covers all 64 districts/thanas or only specific launch cities (e.g., Dhaka & Chattogram) with controlled area lists.

---

## 7. Prioritized Readiness Roadmap (Before Engineering Kickoff)

| Priority | Item | Why It Blocks Development |
| :--- | :--- | :--- |
| **P0 (Blocker)** | Confirm NID Verification Source (EC/Porichoy API vs. 3rd-party KYC) | Determines backend integration architecture, OCR/liveness SDK, cost model, and whether old paper NIDs work. |
| **P0 (Blocker)** | Confirm MVP Platform (Android / Web / Both) & Language (Bangla + English vs. English) | Drives tech stack, UI/UX design system, and camera/OCR implementation. |
| **P0 (Blocker)** | Sign off on `[Proposed, not in PRD]` Admin Scope & SLAs | Determines whether an internal Admin Portal is built in Sprint 1–2 alongside the user app. |
| **P1 (High)** | Define Per-Category Listing Schemas, Active Ad Cap, & Launch City/Area List | Needed for database schema design, form validation, and search indexing. |
| **P1 (High)** | Add Missing Flows: Settings/Unblock, Phone Change, Account Deletion, `REJECTED` Listing State | Eliminates dead-end UI references (e.g., `"Unblock in Settings"` in Flow B.4). |
| **P2 (Medium)** | Add KPIs/Analytics Events & Concrete NFR Baselines | Enables telemetry instrumentation and load/performance testing before launch. |

---

## 8. Key Ambiguities & Clarification Questions for Product Owner

To finalize `PRD.md` for design and engineering, please confirm the following:

1. **Admin & Moderation Scope (`[Proposed, not in PRD]`):** Do you approve including the full Admin Portal scope (Support Admin vs. Super Admin, Manual KYC Review Queue, Listing Moderation, Priority Reports, Suspensions, NID Bans, Appeals, Fraud Dashboard, and Audit Logs) in the MVP?
2. **NID Verification Source:** Will you integrate with the **Bangladesh Election Commission (EC) / Porichoy API** directly, or use a **third-party KYC vendor**? (This affects cost per verification, latency, and whether Bangla-only old paper NIDs are supported alongside Smart Cards.)
3. **Target Platforms for MVP:** Is the MVP launching as an **Android App**, **Mobile-Responsive Web App**, or **Both**?
4. **Language Support:** Should the MVP launch in **English + Bangla (bilingual)** from Day 1, or English-only first?
5. **Launch Geography:** Which exact cities/areas are included at launch (e.g., Dhaka only, major divisional cities, or all of Bangladesh)?
6. **Commercial Reseller Guardrail:** How many **active listings** should a single `VERIFIED` user be allowed to have at one time (e.g., max 5 active ads) to keep commercial resellers out?
7. **Chat Capabilities:** In 1-on-1 chat, should users be allowed to send **photos** (e.g., extra device angles, IMEI/box photo), or **text-only** for MVP to reduce abuse and storage costs?
8. **Account Deletion & Recycled SIMs:** If a `VERIFIED` user requests account deletion, should we purge all NID data immediately (retaining `nid_hash` only for `BANNED` accounts)? And how should recycled phone numbers previously linked to banned accounts be handled?
9. **Admin SLAs & Listing TTL:** Do you confirm the proposed **30-day listing expiry**, **24h Manual KYC SLA**, and **2h HIGH-priority report SLA**?
