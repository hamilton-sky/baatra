---
stepsCompleted: [step-01-validate-prerequisites, step-02-design-epics]
inputDocuments:
  - Docs/bmad/prd.md
  - Docs/Technical Specification.md
---

# baatra - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for baatra, decomposing the requirements from the PRD and Technical Specification into implementable stories.

## Requirements Inventory

### Functional Requirements

**Phase 1 — MVP**

FR1: Business owner can register a listing via web form without creating an account
FR2: Business owner can register a listing via WhatsApp bot (structured Q&A flow)
FR3: Business owner can submit one image during registration (web or WhatsApp)
FR4: Business owner receives a WhatsApp confirmation message immediately on submission
FR5: Business owner receives a WhatsApp notification when their listing is approved
FR6: Business owner receives a WhatsApp notification with a free-text reason when their listing is rejected
FR7: Business owner can resubmit a rejected listing (via web or WhatsApp)
FR8: Business owner can update name, phone, hours, neighborhood, and service description via self-serve dashboard
FR9: Listing displays: business name, category, city, neighborhood, phone number, hours, and one image
FR10: Listing displays auto-calculated Erev Shabbat closing time (derived from sunset via @hebcal/core, not manually entered)
FR11: Community member can search by city and category
FR12: Community member can filter search results to currently-open businesses only ("open now")
FR13: Community member can view full listing details
FR14: Community member can call a business directly from the listing with a single tap (no intermediate screen)
FR15: Community member sees a meaningful message when search returns zero results
FR16: Community member can opt in to be notified when matching businesses appear (contact capture only — dispatch is Phase 2)
FR17: Admin can view a queue of pending listings sorted by submission date
FR18: Admin can view full details of a pending listing including the submitted image
FR19: Admin can approve a listing, making it immediately live and searchable
FR20: Admin can reject a listing with a free-text reason, which is sent to the business owner via WhatsApp
FR21: Admin can view unmatched (zero-results) searches grouped by category and city, sorted by frequency
FR22: System records a phone-tap event each time a searcher taps the call button on a listing
FR23: System records a zero-results event (category, city, timestamp) each time a search returns no listings
FR24: Every business listing page includes Schema.org LocalBusiness structured data (JSON-LD), generated server-side
FR25: Every page includes Open Graph tags (og:title, og:description, og:image) and a Hebrew meta description
FR26: Every page exposes datePublished and dateModified meta values
FR27: Category + city pages (e.g., /bnei-brak/cleaning) use answer-first content pattern: H2 poses search question, first paragraph answers directly
FR28: robots.txt allows all crawlers with no exclusions, AI crawlers included
FR39: Public pages (homepage, category + city, business) pre-rendered to static HTML, re-rendered on listing change; readable without JavaScript (pre-launch)
FR40: Short Q&A section with matching FAQPage JSON-LD on business and category + city pages
FR41: sitemap.xml lists all public business and category + city pages with lastmod
FR29: All calls to external APIs (WhatsApp, image storage, Shabbat times) are made server-side only — no browser-to-external-API communication
FR30: All UI is in Hebrew with full RTL layout; dir="rtl" applied at component level, not only on body
FR31: Business owner can set a per-business Erev Shabbat offset in minutes (e.g., 40, 60, or 90 minutes before sunset)

**Phase 2 — Search & AI**

FR32: Community member search queries are matched against listings using vector similarity (pgvector) in addition to keyword matching
FR33: Business listing embeddings are generated and stored when a listing is published, and regenerated when listing content changes
FR34: When admin opens a pending listing with an attached image, Claude Vision automatically pre-populates editable fields (name, category, phone, hours) from the image
FR35: Admin can review and override any pre-filled field before approving; all fields remain editable regardless of OCR output
FR36: On image upload, system runs an AI modesty pre-filter and flags images that may contain people
FR37: AI flag surfaces a visible warning on the admin review page but does not auto-reject — human approval always required
FR38: When a new listing is approved, system sends a WhatsApp notification to all opted-in searchers whose saved {category, city} matches the new listing

### NonFunctional Requirements

**Performance**
NFR-P1: Page LCP (Largest Contentful Paint) < 2.5 seconds on standard connection; validated on actual Netfree-filtered connection before Phase 1 launch
NFR-P2: Search results appear within 2 seconds; search API responds in < 1s; single API call for initial data (no waterfall)
NFR-P3: All listing images stored in Supabase Storage, served via Cloudflare CDN. Max uploaded image size: 2MB; served size target: < 300KB
NFR-P4: Admin review queue loads within 3 seconds for up to 200 pending listings

**Security**
NFR-S1: Admin panel (/admin/*) accessible only to authenticated internal team members — no public access, no business owner access
NFR-S2: Business owner self-serve dashboard access-controlled per listing — owner can only view and edit their own listing
NFR-S3: All public pages (search, listing detail, category pages) require no login — open access by design
NFR-S4: All data in transit uses HTTPS (TLS 1.2+). Supabase handles encryption at rest
NFR-S5: Phone numbers in zero-results notify list not exposed in any public-facing page, API response, or log
NFR-S6: WhatsApp Business API keys, Supabase keys, and AI API keys are server-side environment variables only — never shipped to the browser
NFR-S7: Image upload accepts only image/jpeg and image/png. File type validated server-side, not only by file extension

**Scalability**
NFR-SC1: Phase 1 target: up to 500 concurrent searchers and 150 active listings per city. Architecture must not require re-platforming to reach 5×
NFR-SC2: Supabase free/pro tier is sufficient through Phase 2. Scaling trigger: evaluate upgrade when listings exceed 5,000 or DAU exceeds 2,000
NFR-SC3: Adding a new city requires only a data operation (city record + listings) — no code deployment required

**Accessibility**
NFR-A1: WCAG 2.1 AA compliance on all public-facing pages
NFR-A2: Text size adjustable via user preference. Minimum base font: 16px
NFR-A3: All interactive elements have minimum touch target size of 44×44px
NFR-A4: RTL layout component-native using CSS logical properties (margin-inline-start, etc.) — not achieved via overrides on LTR components

**Reliability**
NFR-R1: Target uptime 99.5% monthly (frontend host, NestJS host and Supabase SLAs)
NFR-R2: WhatsApp notification failure must not block listing approval — admin can approve; notification retried asynchronously
NFR-R3: If hebcal API unavailable, listing page shows static business hours only — no error state shown, no page failure

**Integration**
NFR-I1: All external integrations (WhatsApp, Claude API, hebcal) called server-side only — browser makes zero direct calls to external services
NFR-I2: Stripe and iCount integrations are Phase 3 only — no payment infrastructure in Phase 1 or Phase 2 codebase
NFR-I3: WhatsApp webhook endpoint validates incoming message signatures before processing any inbound message

### Additional Requirements

**Infrastructure & Stack**
- Frontend: React (Vite) single-page app. Calls only the NestJS API.
- Backend: NestJS (TypeScript) REST API. Owns all calls to Supabase, Claude, WhatsApp, hebcal, Stripe/iCount.
- SEO: NestJS serves the SPA shell with per-route head tags (meta, Open Graph, JSON-LD) injected into the initial HTML.
- Styling: Tailwind CSS, RTL-native component library from day one
- Database: Supabase (PostgreSQL + pgvector extension enabled from start)
- File storage: Supabase Storage for listing images, served via built-in Cloudflare CDN
- Hosting: static host/CDN for the React build + Node host for NestJS (providers to be chosen); single origin preferred
- Shabbat times: @hebcal/core + Hebcal API. Never hardcode Friday hours.
- WhatsApp: 360dialog (preferred for Israeli market) or Twilio as fallback. Server-side only.
- AI: Claude Sonnet via Anthropic SDK directly. No LangChain/LangGraph.
- Payments: Stripe + iCount — Phase 3 only, zero payment code in Phase 1/2

**Architecture Constraints**
- Browser never calls external APIs directly. All requests: Browser (React) → NestJS API → Claude API / Supabase / WhatsApp API
- Netfree approval process must be initiated from Day 1 (takes weeks to months; blocking for launch)
- Terms of Service must explicitly forbid images of people (supports Netfree committee review)
- Admin review dashboard at /admin/review required from Phase 1

**Phase 1 Setup (foundational first)**
- React (Vite) + NestJS + Supabase project scaffold
- PostgreSQL schema design and migration
- RTL-native component library
- Deployment pipeline for frontend and NestJS API
- Netfree submission initiated
- WhatsApp bot Q&A flow (no OCR in Phase 1)

### UX Design Requirements

UX-DR1: Homepage displays City Selector first (before search bar) — sets context for everything below
UX-DR2: Central search bar supports natural language input with community-specific terminology (mehadrin, glatt, chalav Yisrael, etc.)
UX-DR3: Category grid uses minimalist icons (Food, Fashion, Professionals, Home Services, Education) visible on homepage
UX-DR4: Search results offer toggle between Visual Mode (masonry card grid showing listing image) and Economic Mode (compact table: Name | Category | Status | Location | Action)
UX-DR5: Business listing page has floating action bar (Call Now · WhatsApp · Waze) — one tap, always visible on mobile
UX-DR6: On Friday, listing page shows live Erev Shabbat countdown ("Closing in 2h 14m") calculated from that week's sunset — not static text
UX-DR7: Mobile-first layout throughout. Primary searcher use case is phone in hand. Desktop serves business owners and admin.
UX-DR8: Business owner dashboard access via OTP (SMS or Email). Google Auth optional pending Netfree compatibility check.
UX-DR9: Economic Mode (table view) required for users on restricted bandwidth or strict filter profiles — must be fast-loading and text-only

### FR Coverage Map

FR1: Epic 1 — Web registration (no account required)
FR2: Epic 3 — WhatsApp bot registration channel
FR3: Epic 1 — Image submission (web); Epic 3 shares pipeline via WhatsApp channel
FR4: Epic 1 — WhatsApp submission confirmation
FR5: Epic 1 — WhatsApp approval notification
FR6: Epic 1 — WhatsApp rejection notification + reason
FR7: Epic 1 — Resubmit rejected listing
FR8: Epic 4 — Self-serve edit dashboard
FR9: Epic 1 — Listing display fields
FR10: Epic 1 — Auto-calculated Erev Shabbat closing time (@hebcal/core)
FR11: Epic 2 — City + category search
FR12: Epic 2 — Open-now filter
FR13: Epic 2 — Full listing detail view
FR14: Epic 2 — One-tap call (no intermediate screen)
FR15: Epic 2 — Zero-results message
FR16: Epic 2 — Zero-results notify opt-in (contact capture)
FR17: Epic 1 — Admin pending queue
FR18: Epic 1 — Admin listing detail + image view
FR19: Epic 1 — Admin approve → listing live
FR20: Epic 1 — Admin reject + WhatsApp reason sent
FR21: Epic 1 — Admin zero-results dashboard
FR22: Epic 2 — Phone-tap event logging
FR23: Epic 2 — Zero-results event logging
FR24: Epic 2 — Schema.org LocalBusiness JSON-LD (server-side)
FR25: Epic 2 — Open Graph tags + Hebrew meta description
FR26: Epic 2 — datePublished / dateModified meta
FR27: Epic 2 — Answer-first content on category+city pages
FR28: Epic 2 — robots.txt open to all crawlers
FR39: Epic 2 — Pre-rendered public pages
FR40: Epic 2 — Q&A sections + FAQPage JSON-LD
FR41: Epic 2 — sitemap.xml
FR29: Epic 1 — Server-side-only API calls (architectural constraint, enforced from day 1)
FR30: Epic 1 — Hebrew RTL at component level (dir="rtl" on components, not only body)
FR31: Epic 1 — Per-business Erev Shabbat offset (minutes before sunset)
FR32: Epic 5 — pgvector semantic search
FR33: Epic 5 — Listing embeddings generated on publish / regenerated on update
FR34: Epic 5 — Claude Vision OCR pre-fill on admin review page
FR35: Epic 5 — Admin override of pre-filled fields (all fields remain editable)
FR36: Epic 5 — AI modesty pre-filter on image upload
FR37: Epic 5 — AI flag visible on admin page; no auto-reject
FR38: Epic 5 — Zero-results WhatsApp dispatch to opted-in searchers on listing approval

## Epic List

### Epic 1: Platform Foundation & Business Registration (Web)
Business owner can register via web form, receive WhatsApp notifications, be reviewed by admin, and go live as a searchable listing. Project foundation (React + NestJS scaffold, DB schema, RTL component library, deployment pipeline) delivered as first stories within this epic.
**FRs covered:** FR1, FR3, FR4, FR5, FR6, FR7, FR9, FR10, FR17, FR18, FR19, FR20, FR21, FR29, FR30, FR31

### Epic 2: Community Searcher — Search & Discovery
Community member can search by city/category, filter by open-now, view full listing, call with one tap, opt in for zero-results notifications. SEO/AEO structured data and analytics instrumentation included.
**FRs covered:** FR11, FR12, FR13, FR14, FR15, FR16, FR22, FR23, FR24, FR25, FR26, FR27, FR28, FR39, FR40, FR41

### Epic 3: Business Owner — WhatsApp Registration
Business owner can register entirely via WhatsApp bot without a browser. New input channel (webhook, bot conversation flow, image receipt via WhatsApp) feeding the same admin review queue as Epic 1.
**FRs covered:** FR2 (+ WhatsApp channel extension of FR3/4/5/6/7 pipeline)

### Epic 4: Business Owner — Self-Serve Dashboard
Business owner can authenticate via OTP and update their own listing post-approval: name, phone, hours, neighborhood, service description.
**FRs covered:** FR8 + NFR-S2

### Epic 5: AI-Powered Search & Admin Assist *(Phase 2)*
Semantic search via pgvector, Claude Vision OCR pre-fill on admin review page, AI modesty pre-filter on image upload, zero-results notification dispatch to opted-in searchers.
**FRs covered:** FR32, FR33, FR34, FR35, FR36, FR37, FR38

---

## Epic 1: Platform Foundation & Business Registration (Web)

Business owner can register via web form, receive WhatsApp notifications, be reviewed by admin, and go live as a searchable listing. Project foundation (React + NestJS scaffold, DB schema, RTL component library, deployment pipeline) delivered as first stories.

### Story 1.1: Project Scaffold & RTL Foundation

As the development team,
I want a deployed React (Vite) frontend and NestJS API with Supabase connected to NestJS, Tailwind CSS configured RTL-native, and a live deployment pipeline for both,
So that all subsequent stories have a compliant, working foundation to build on.

**Acceptance Criteria:**

**Given** the repo is initialized
**When** the deployment pipeline runs
**Then** frontend and API are live at a preview URL with no build errors

**Given** any page loads
**When** DOM is inspected
**Then** `html` element has `dir="rtl"` and all layout uses CSS logical properties (`margin-inline-start`, `padding-inline-end`, etc.) — not LTR overrides

**Given** environment is configured
**When** app starts
**Then** Supabase client exists only in NestJS; service role key is never in a `VITE_`-prefixed variable or the frontend bundle; browser receives zero Supabase credentials

**Given** any page in the app
**When** loaded and browser network tab is inspected
**Then** zero external API calls originate from the browser (all requests go to the NestJS API)

**Given** initial DB migration is applied
**When** run against Supabase
**Then** `listings` table exists with columns: `id`, `business_name`, `category`, `city`, `neighborhood`, `phone`, `hours_open`, `hours_close`, `erev_shabbat_offset_minutes` (integer, default 60), `image_url`, `status` (enum: pending/approved/rejected), `rejection_reason`, `submitter_phone`, `created_at`, `updated_at`

---

### Story 1.2: Business Registration Web Form

As a business owner,
I want to register my listing via a web form without creating an account,
So that I can be discoverable by community members searching for my services.

**Acceptance Criteria:**

**Given** the registration form at `/register`
**When** owner fills required fields (business name, category, city, neighborhood, phone, hours) and submits
**Then** listing is created in DB with `status = 'pending'` and owner sees Hebrew success confirmation message

**Given** form submission includes an image file
**When** server validates and stores it
**Then** image is uploaded to the NestJS API and saved to Supabase Storage by NestJS (not direct browser upload); only `image/jpeg` and `image/png` accepted; validated server-side by MIME type not file extension; max 2MB enforced server-side

**Given** invalid file type is uploaded (e.g., `.gif`, `.webp`, `.exe`)
**When** server validates
**Then** server returns error; listing is not created; owner sees meaningful Hebrew error message

**Given** form is rendered on mobile
**When** page loads
**Then** all interactive elements have minimum touch target 44×44px; base font is 16px; layout is fully RTL; form flows right-to-left

**Given** form is submitted
**When** the NestJS API handles it
**Then** zero direct browser-to-Supabase calls occur; all processing goes through NestJS

---

### Story 1.3: Listing Detail Page with Erev Shabbat

As a community member,
I want to view a business's full details on a dedicated listing page,
So that I can see all relevant information before deciding to call.

**Acceptance Criteria:**

**Given** an approved listing exists
**When** `/listing/[id]` is accessed
**Then** page renders server-side with: business name, category, city, neighborhood, phone, hours, one image (if exists), and computed Erev Shabbat closing time

**Given** listing page loads on a Friday before sunset
**When** `@hebcal/core` computes sunset for the business's city coordinates
**Then** page displays Erev Shabbat closing time = sunset minus `erev_shabbat_offset_minutes` (uses per-business value, defaulting to 60 if not set)

**Given** business owner set their Erev Shabbat offset to 40, 60, or 90 minutes during registration
**When** listing page renders
**Then** that exact offset value is used in the calculation — not a hardcoded default

**Given** hebcal API or library call fails
**When** listing page loads
**Then** page shows static business hours only; no error state shown to user; page does not fail or throw

**Given** listing page is requested
**When** the page renders
**Then** listing data comes from a single NestJS API call; LCP target < 2.5s; no data fetch waterfall; listing head tags (meta, OG, JSON-LD) are present in the initial HTML

---

### Story 1.4: WhatsApp Notification Service

As a business owner,
I want to receive WhatsApp messages when my listing is submitted, approved, or rejected,
So that I know the status without needing to check a website.

**Acceptance Criteria:**

**Given** a listing is submitted via web form and saved with `status = 'pending'`
**When** the NestJS API saves it
**Then** WhatsApp message is sent to `submitter_phone` within 60 seconds confirming submission is under review

**Given** admin approves a listing
**When** status changes to `'approved'`
**Then** WhatsApp message is sent to `submitter_phone` confirming listing is live

**Given** admin rejects a listing with free-text reason
**When** status changes to `'rejected'`
**Then** WhatsApp message is sent to `submitter_phone` containing the rejection reason verbatim; message includes resubmit link

**Given** WhatsApp API (360dialog/Twilio) is unavailable when notification is attempted
**When** send fails
**Then** listing status change is NOT rolled back; failure is logged server-side; retry is queued asynchronously; admin sees action as completed regardless

**Given** WhatsApp API credentials
**When** app starts
**Then** all keys are read from server-side environment variables only; never in `VITE_`-prefixed variables; never shipped to browser; all WhatsApp API calls go through NestJS

---

### Story 1.5: Admin Review Queue

As an admin,
I want to view a queue of pending listings sorted by submission date,
So that I can review and process them in order.

**Acceptance Criteria:**

**Given** listings with `status = 'pending'` exist
**When** authenticated admin navigates to `/admin/review`
**Then** queue shows all pending listings sorted by `created_at` ascending, displaying: business name, category, city, submission timestamp, image thumbnail

**Given** `/admin/review` is accessed by an unauthenticated user or non-admin
**When** request is processed
**Then** request is rejected with 401/403; no listing data is returned; no redirect to a page that exposes data

**Given** admin is authenticated and clicks a pending listing
**When** detail view loads
**Then** full listing is shown: all submitted fields, full-size image from Supabase Storage, Approve and Reject buttons

**Given** up to 200 pending listings in queue
**When** admin loads `/admin/review`
**Then** page loads within 3 seconds (NFR-P4)

**Given** admin authentication check runs
**When** session is verified server-side
**Then** only users whose identity matches the authorized admin list (server-side env var) can access any `/admin/*` route

---

### Story 1.6: Admin Approve & Reject

As an admin,
I want to approve or reject a pending listing with a mandatory reason on rejection,
So that approved listings go live immediately and rejected owners receive actionable feedback.

**Acceptance Criteria:**

**Given** admin views a pending listing
**When** admin clicks Approve
**Then** listing `status` changes to `'approved'`; listing is immediately queryable in search; WhatsApp approval notification sent via Story 1.4 service

**Given** admin views a pending listing and enters free-text reason
**When** admin clicks Reject
**Then** listing `status` changes to `'rejected'`; `rejection_reason` saved; WhatsApp rejection notification with reason sent; listing removed from pending queue

**Given** admin attempts to reject without entering a reason
**When** form is submitted
**Then** reject action is blocked server-side; admin sees Hebrew validation message requiring reason text; status does not change

**Given** approved listing at `/listing/[id]`
**When** accessed by any user with no login
**Then** listing is fully visible (NFR-S3)

**Given** WhatsApp notification fails during approve or reject
**When** API call errors
**Then** status change is committed to DB regardless; failure is logged; admin sees action confirmed; notification retried asynchronously

---

### Story 1.7: Listing Resubmit Flow

As a business owner,
I want to update and resubmit a rejected listing,
So that I can correct the issue and get my listing approved.

**Acceptance Criteria:**

**Given** a listing has `status = 'rejected'`
**When** business owner accesses the resubmit URL included in the rejection WhatsApp message
**Then** edit form is pre-populated with previously submitted data and displays rejection reason prominently in Hebrew

**Given** business owner edits fields and resubmits
**When** form is submitted
**Then** listing `status` changes to `'pending'`; listing reappears in admin review queue; owner receives WhatsApp submission confirmation via Story 1.4 service

**Given** resubmit URL is accessed
**When** request is made without a valid token
**Then** access is denied; listing data is not exposed; resubmit URL uses a cryptographically random token tied to the listing, not a guessable ID

**Given** business owner uploads a new image on resubmit
**When** image is validated and saved
**Then** new image replaces old image in Supabase Storage; old image is deleted; same server-side validation applies (JPEG/PNG only, max 2MB, MIME validated)

---

### Story 1.8: Admin Zero-Results Dashboard

As an admin,
I want to view unmatched searches grouped by category and city sorted by frequency,
So that I can prioritize business recruitment to fill the most-searched gaps.

**Acceptance Criteria:**

**Given** zero-results events are logged by the Epic 2 search feature
**When** admin views `/admin/zero-results`
**Then** dashboard shows: category, city, count of zero-result searches — sorted by count descending

**Given** `/admin/zero-results` is accessed
**When** request is made by unauthenticated or non-admin user
**Then** request is rejected with 401/403; zero data is exposed

**Given** no zero-results events have been logged yet
**When** admin views the dashboard
**Then** page shows empty state in Hebrew — no error, no broken layout

**Given** dashboard is viewed
**When** admin selects a city filter
**Then** table updates to show only zero-results categories for that city, sorted by frequency

---

## Epic 2: Community Searcher — Search & Discovery

Community member can search by city/category, filter by open-now, view full listing, call with one tap, opt in for zero-results notifications. SEO/AEO structured data and analytics instrumentation included.

### Story 2.1: Homepage & City/Category Search

As a community member,
I want to select my city and search by category or keyword on the homepage,
So that I can quickly find businesses relevant to me.

**Acceptance Criteria:**

**Given** homepage at `/`
**When** page loads
**Then** City Selector is shown before the search bar; user selects or confirms city first; selection persists for the session

**Given** city is selected
**When** user types a search query or selects a category from the grid
**Then** search is triggered for that city + category/keyword combination server-side

**Given** homepage renders
**When** category grid is displayed
**Then** grid shows minimalist icons for at minimum: Food, Fashion, Professionals, Home Services, Education — tapping a category triggers search for that category in the selected city

**Given** homepage
**When** the page renders
**Then** initial content needs at most one NestJS API call; RTL layout; mobile-first; touch targets ≥ 44×44px; base font ≥ 16px

---

### Story 2.2: Search Results Page (Visual & Economic Mode)

As a community member,
I want to see search results in either a visual card grid or a compact table, and filter by currently open businesses,
So that I can find a business quickly whether I prefer images or load speed.

**Acceptance Criteria:**

**Given** search is executed for city + category
**When** results page loads
**Then** results display in Visual Mode: masonry card grid showing image, business name, neighborhood, hours, call button per listing

**Given** results are displayed
**When** user toggles to Economic Mode
**Then** results display as compact table: Business Name | Category | Status | Location | Action — text-only, no images, minimal payload, suitable for slow filtered connections (UX-DR9)

**Given** results page is displayed
**When** user toggles "Open Now" filter
**Then** results are filtered server-side to show only listings whose current hours include the current server time; Erev Shabbat closing time applied on Fridays using `@hebcal/core`

**Given** search executes server-side
**When** results render
**Then** results appear within 2 seconds (NFR-P2); single API call, no data waterfall

**Given** NFR-SC3 requirement
**When** a new city is added via data operation (no code deploy)
**Then** search works for that city immediately; city appears in City Selector without code changes

---

### Story 2.3: One-Tap Call & Phone Event Logging

As a community member,
I want to call a business with a single tap from the listing page,
So that I can reach them immediately without extra steps.

**Acceptance Criteria:**

**Given** listing detail page
**When** user taps the phone number or Call Now button
**Then** device initiates call directly via `tel:` link; no intermediate confirmation screen appears

**Given** Call Now is tapped
**When** tap event fires
**Then** phone-tap event is logged server-side before or concurrent with initiating the call: `listing_id`, `city`, `category`, `timestamp` — no PII about the caller stored

**Given** listing page on mobile
**When** page renders
**Then** floating action bar (Call Now · WhatsApp · Waze) is fixed-position and always visible; each action meets ≥ 44×44px touch target; WhatsApp link opens chat with business's phone number; Waze link opens navigation to business city/neighborhood (UX-DR5)

**Given** phone-tap event logging fails server-side
**When** write errors
**Then** call is NOT blocked; user still reaches the business; error is logged silently without surfacing to user

---

### Story 2.4: Zero-Results Flow & Notify Opt-In

As a community member,
I want to see a helpful message when my search returns nothing and opt in to be notified when matching businesses appear,
So that I am not stranded and can be updated automatically when supply arrives.

**Acceptance Criteria:**

**Given** search returns no listings for city + category
**When** results page renders
**Then** meaningful Hebrew message is shown (e.g., "לא מצאנו עסקים בקטגוריה זו בעירך. אנחנו עובדים על זה.") with opt-in offer below

**Given** zero-results message is shown
**When** user enters their phone number and taps opt-in
**Then** phone number is saved server-side linked to `{category, city}`; user sees Hebrew confirmation; number is not exposed in any public response, API reply, or browser network log (NFR-S5)

**Given** any search executes and returns zero results
**When** search completes server-side
**Then** zero-results event is logged: `category`, `city`, `timestamp` (FR23) — feeds admin zero-results dashboard from Story 1.8

**Given** opt-in form is submitted
**When** the NestJS API handles it
**Then** all processing goes through NestJS; no direct browser call to external service; phone number never appears in browser network requests to third parties

**Given** opted-in phone number is stored
**When** retrieved
**Then** number is tagged with `{category, city}` only; not used for any other purpose; not returned by any public-facing endpoint

---

### Story 2.5: SEO/AEO — Structured Data & Category Pages

As baatra,
I want every listing and category page to include structured data and be fully crawlable,
So that businesses appear in general search results and AI search surfaces from day one.

**Acceptance Criteria:**

**Given** any business listing page
**When** pre-rendered by NestJS
**Then** page includes Schema.org `LocalBusiness` JSON-LD auto-generated from listing data: name, category, city, neighborhood, telephone, openingHours, image, `datePublished`, `dateModified`

**Given** any page in the app
**When** rendered
**Then** Open Graph tags present: `og:title`, `og:description`, `og:image`; Hebrew meta description present; `datePublished` and `dateModified` meta values present

**Given** category + city page (e.g., `/bnei-brak/cleaning`)
**When** page renders
**Then** H2 poses the search question in Hebrew; first paragraph answers it directly (answer-first AEO pattern); content generated server-side from listing data — no manual authoring required

**Given** `robots.txt`
**When** any crawler requests it
**Then** file allows all crawlers, AI crawlers included (GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot, Google-Extended), with no `Disallow` rules, and points to `sitemap.xml`

**Given** a listing is updated (name, hours, image, etc.)
**When** page re-renders
**Then** `dateModified` updates automatically to current timestamp; structured data reflects updated content

**Given** listing page
**When** NestJS serves the page
**Then** all structured data and meta tags are present in the initial HTML response — not added client-side; crawlers and WhatsApp previews see them without executing JavaScript

**Given** the homepage, any category + city page or any approved business page
**When** fetched with JavaScript disabled (e.g. `curl`)
**Then** the HTML body contains the visible content: business name, category, city, neighborhood, phone, hours, answer-first copy and Q&A section; React hydrates the same markup in the browser

**Given** a listing is approved, edited or removed
**When** the change is saved
**Then** its business page and the category + city pages it appears on are re-rendered within 5 minutes; `sitemap.xml` is updated

**Given** any business page or category + city page
**When** pre-rendered
**Then** it includes a Q&A section of 3–5 questions answered in one or two sentences each, generated from listing data, with `FAQPage` JSON-LD matching the visible text exactly
