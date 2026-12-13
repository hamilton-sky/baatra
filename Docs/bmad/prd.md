---
stepsCompleted: [step-01-init, step-02-discovery, step-02b-vision, step-02c-executive-summary, step-03-success, step-04-journeys, step-05-domain, step-06-innovation-skipped, step-07-project-type, step-08-scoping, step-09-functional, step-10-nonfunctional]
inputDocuments:
  - Docs/bmad/prfaq-baatra.md
  - Docs/bmad/research/market-haredi-business-directory-research-2026-04-30.md
  - Docs/bmad/research/technical-baatra-tech-stack-validation-research-2026-04-30.md
  - Docs/Technical Specification.md
workflowType: 'prd'
classification:
  projectType: web_app
  domain: general
  domainNotes: community marketplace/directory with Netfree/Etrog compliance, RTL/Hebrew, Israeli payments, WhatsApp onboarding, AI image moderation
  complexity: medium
  projectContext: greenfield
---

# Product Requirements Document - baatra

**Author:** Yafit Hamilton
**Date:** 2026-04-30

---

## Executive Summary

baatra is a community-exclusive business directory for the Haredi sector in Israel. It enables local business owners — across all trades and professions — to be found by community members searching through Netfree and Etrog-filtered internet. Netfree/Etrog compliance is a prerequisite for operating in this market, not a differentiator.

The product solves a structural gap in the Haredi local economy: a thriving informal business ecosystem — word of mouth, WhatsApp groups, community papers — with no searchable, persistent infrastructure. Business owners currently advertise without measurability and disappear from view when a post scrolls away. Searchers have no structured place to find community-owned professionals. No competitor fills this gap.

baatra targets two users: the **business owner** who needs permanent, discoverable presence within the community, and the **community member** who needs a structured, trusted place to find local professionals. The business owner is the paying customer; the searcher drives demand. Women-owned home businesses are the initial entry point — the most underserved segment — but the platform serves all community businesses.

**Launch focus:** Bnei Brak, Jerusalem, Elad, Beitar, Modi'in Illit. Depth before breadth. Categorical coverage per city is required before opening to searchers — a search with zero results kills trust permanently.

### What Makes This Special

The Haredi local economy runs on word of mouth and ephemeral posts — tools that disappear the moment the conversation moves on. No structured, searchable, permanent directory exists for this community. baatra is the first.

Competitors (Easy, 144, Prog.co.il) are not built for this audience and offer no community-specific trust signal. They share the same blind spot: reach without relevance, advertising without feedback, presence without proof.

The core conversion loop: a business owner registers (free, under five minutes, WhatsApp onboarding available) → goes live → receives her first inbound call from a community searcher → becomes an ambassador. Every friction between registration and that first call is a retention risk. The "aha moment" is the first call, not the listing going live — this is a direct requirement on the onboarding and listing-live flow.

The long-term moat is not the directory — it is community vouching. Named recommendations ("Chaya M. recommends Rivka L.") from real community members that cannot be faked, gamed, or replicated by a mainstream platform adding a filter. The directory is the entry point; the trust layer is the defensible asset.

### Project Classification

| Attribute | Value |
|-----------|-------|
| **Project Type** | Web app (desktop/mobile optimized, no native app) |
| **Domain** | Community marketplace / local business directory |
| **Compliance Constraints** | Netfree/Etrog content standards, Hebrew RTL, Israeli payment infrastructure (Stripe + iCount), AI image moderation for modesty compliance |
| **Complexity** | Medium |
| **Project Context** | Greenfield |

---

## Success Criteria

### User Success

**Business Owner**
- Goes live in under 5 minutes from starting registration (web or WhatsApp)
- Receives her first inbound call traced to baatra — this is the "aha moment" that converts her to an ambassador
- Can update her listing (name, phone, hours, neighborhood, service) in under 1 minute via self-serve dashboard

**Community Member / Searcher**
- Finds at least one result per major category in every city baatra markets in (categorical coverage is a hard prerequisite before any public launch)
- Phone tap rate: primary engagement signal — searcher found a result and called. This is the strongest proxy for "it worked"
- Return visit rate: a returning searcher indicates platform habit, not one-time word-of-mouth

### Business Success

**6-Month Targets (Bnei Brak)**

| Metric | Target | Notes |
|--------|--------|-------|
| Active listings | 150 | Distribution across categories matters more than total count |
| Paid conversion rate | ≥10% healthy / ≥5% acceptable | Below 5% = free tier over-delivers; revisit paid value proposition |
| Churn (Month 2+) | Primary retention signal | Track *why* — no calls? Didn't understand value? Price? |
| Zero-results rate | Tracked per category/city | Not a KPI to hit — a task list for business recruitment |

**Pre-Launch Hard Requirement (Category Coverage — Bnei Brak)**

| Category | Minimum Listings Before Launch |
|----------|-------------------------------|
| Cleaning | 5+ |
| Sewing / Design | 5+ |
| Food / Catering | 5+ |
| Beauty / Wellness | 5+ |
| Private Tutoring | 3+ |

A search returning zero results is the kill condition for Phase 1 trust.

### Technical Success

- All pages load and function correctly through Netfree and Etrog-filtered browsers
- No external API calls from the browser (all third-party calls server-side only — Netfree compliance requirement)
- Phone tap, return visit, and zero-results rate are instrumented and reportable from day one
- Listing review queue: human reviewer can approve/reject within 24 hours of submission

### Measurable Outcomes

The three proxy metrics for searcher-side health:
1. **Phone tap rate** — clicked call button after a search result. Primary signal.
2. **Return visit rate** — same user searches again within 30 days. Indicates habit formation.
3. **Zero-results rate** — searches that returned no listings. Drives business recruitment prioritization.

---

## Product Scope

### Phase 1 — MVP

- Free business registration (web form + WhatsApp onboarding)
- One image per listing (free — part of the base product)
- Search by city and category
- Human review before publish (nothing auto-publishes)
- Self-serve edit dashboard: name, phone, hours, neighborhood, service description
- Basic phone tap + zero-results instrumentation

### Phase 2 — Search & AI

- Semantic search via pgvector (natural language, community-specific terminology)
- Claude Vision pre-fill on admin review page (OCR assist)
- AI image modesty pre-filter (flags for human review, does not auto-reject)
- Zero-results notification dispatch to opted-in searchers

### Phase 3 — Monetization & Intelligence

- Image gallery (2+ images beyond the first — ₪79/month)
- Top-of-category placement (₪149/month)
- Subscription billing via Stripe + iCount (Israeli tax invoices)
- Analytics dashboard: views, phone taps, WhatsApp clicks per listing (business owner facing)
- Community vouching: named recommendations ("Chaya M. recommends Rivka L.")

### Phase 4 — AI Concierge (Year 2)

- Conversational search with RAG over listings
- Intent-based search ("Gift for a bride under ₪300")
- Latent category tagging
- Owner-side OCR shortcut

---

## Web App Specific Requirements

### Project-Type Overview

baatra is a single-page web application: a React (Vite) frontend that talks only to baatra's own NestJS backend API. The browser never calls an external service (Supabase, Claude, WhatsApp, hebcal) directly; NestJS makes every such call. This aligns with Netfree technical constraints and keeps all keys on the server. (Stack decision 2026-12-13: replaces the earlier Next.js App Router / SSR plan.)

### Technical Architecture Considerations

- **Rendering:** Client-side rendering (React SPA). Public pages (homepage, category + city pages, business pages) are pre-rendered to static HTML by NestJS from the same React components and hydrated in the browser, so search and AI crawlers that don't run JavaScript see the full content. Pre-rendering is required before launch. Search results, owner dashboard and admin stay client-rendered. The browser calls only the NestJS API.
- **Shabbat hours:** "Open now" filter computed server-side from static business hours. Erev Shabbat closing times calculated dynamically using hebcal. No real-time requirements in Phase 1.

### Browser Support Matrix

| Browser | Priority |
|---------|----------|
| Chrome Desktop | 1 |
| Safari iOS | 1 |
| Chrome Android | 1 |
| Firefox | 2 |
| Samsung Internet | 2 |

Note: Netfree operates at DNS/proxy level on home networks — not a device app. Users access baatra from filtered home WiFi (desktop and mobile) and from regular cellular networks (any browser). Both paths must work correctly.

**Pre-launch requirement:** Performance tested on an actual Netfree-filtered connection before launch. Filtered connections can be slower than standard; LCP must be measured in realistic conditions.

### SEO & AEO Strategy

baatra is built for both SEO and AEO (Answer Engine Optimization) from day one. No community-specific Haredi business directory currently owns this space in AI search — baatra moves to claim it at launch.

**SEO**
- robots.txt open to all crawlers, including AI crawlers (GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot, Google-Extended)
- sitemap.xml covering all public business and category + city pages
- Public pages pre-rendered to static HTML (required before launch) so crawlers that don't run JavaScript see full content
- Every business listing page: Schema.org `LocalBusiness` structured data, Hebrew meta description, Open Graph tags for WhatsApp sharing
- `datePublished` and `dateModified` on all pages — content recency is a primary AI citation signal (95% of ChatGPT citations come from content updated within 10 months)
- Rationale: Haredi users access general internet outside the home (work, street, mobile data). Blocking crawlers would exclude baatra from general search results and AI search surfaces.

**AEO (Answer Engine Optimization)**
- Category + city pages written as answer-first content: question in H2, direct answer immediately below, structured for citation by ChatGPT, Perplexity, and Google AI Overviews
- Schema.org `LocalBusiness` markup on every business page is the core AEO signal for local queries
- Every business page auto-generates structured markup — no manual authoring required
- Clear factual copy: short Hebrew sentences stating who, what, where and when; no marketing filler
- Short Q&A section (3–5 questions, one- or two-sentence answers) on every business and category + city page, with matching `FAQPage` JSON-LD
- Open Graph tags for WhatsApp sharing serve as social signal for AI trust ranking
- First-mover advantage: no competitor currently owns Haredi business discovery in AI search

### Responsive Design

Mobile-first. The primary searcher use case is a phone in hand. Desktop serves business owners during registration and admin during review.

### Performance Targets

- LCP (Largest Contentful Paint): < 2.5 seconds on standard connection; validated on Netfree-filtered connection pre-launch
- Image optimization: all listing images compressed and served via CDN. Unoptimized images are a direct risk on filtered connections.

### Accessibility

- Baseline: WCAG AA
- Adjustable text size: user preference (defined in Technical Specification)
- RTL-first: every component built RTL-native from day one. `dir="rtl"` on body is not sufficient — layout, spacing, icon direction, and form flow all built RTL.

### Implementation Considerations

- No native app features, no push notifications, no app store compliance requirements
- No CLI interface
- WhatsApp integration is server-side only (Business API)

---

## Project Scoping & Phased Development

### MVP Strategy & Philosophy

**MVP Approach:** Categorical coverage before volume. The minimum viable product is not a feature set — it is a trust guarantee: every city baatra opens in has at least one result per major category before a single searcher is directed there. An empty search result is the kill condition.

**Resource Requirements:** Small founding team. Admin review is manual (founder team) in Phase 1. No hired reviewers required until review volume exceeds ~20 listings/day.

### Phase 1 — MVP (Months 1–2)

**Core User Journeys Supported:** Journeys 1, 2, 3, 4, 5 (all Phase 1 journeys)

**Must-Have Capabilities:**
- Free business registration via web form
- Free business registration via WhatsApp bot (Q&A flow, image receipt)
- One image per listing — free, part of base product
- City + category search
- Open-now filter (server-side, hebcal for Erev Shabbat calculation)
- Human review queue: approve / reject with free-text reason
- WhatsApp notifications: submission confirmed, listing approved, listing rejected
- Listing live page with call button (direct dial, logged)
- Self-serve edit dashboard: name, phone, hours, neighborhood, service
- Resubmit flow for rejected listings
- Zero-results message with notify opt-in (contact capture only)
- Admin zero-results dashboard: unmatched searches by category + city, sorted by frequency
- Phone tap event logging
- SEO: Schema.org LocalBusiness, Open Graph, Hebrew meta, datePublished/dateModified, robots.txt open
- AEO: answer-first content structure on category + city pages
- Full RTL, Hebrew throughout
- Netfree/Etrog compliance (server-side-only API calls)

**Scoping decision — zero-results notification dispatch:** Opt-in capture is Phase 1. Notification dispatch (alerting opted-in searchers when a matching business goes live) is Phase 2 — it requires reliable WhatsApp outbound infrastructure that matures with the billing layer.

### Phase 2 — Search & AI (Months 3–4)

- Semantic search via pgvector (Supabase) — "Fix a leak" finds "expert plumber"
- Claude Vision pre-fill on admin review page (OCR assist)
- AI image modesty pre-filter (flags for human review, does not auto-reject)
- Zero-results notification dispatch to opted-in searchers

### Phase 3 — Monetization & Intelligence (Months 5–6)

- Image gallery (2+ images beyond the first — ₪79/month)
- Top-of-category placement (₪149/month)
- Subscription billing: Stripe + iCount (Israeli tax invoices)
- Analytics dashboard: views, phone taps, WhatsApp clicks per listing (business owner facing)
- Community vouching: named recommendations ("Chaya M. recommends Rivka L.")
- Semantic/intent search enhancements

### Phase 4 — AI Concierge (Year 2)

- Conversational search with RAG over the listings database
- Intent-based search ("Gift for a bride under ₪300")
- Latent category tagging
- Owner-side OCR shortcut

### Risk Mitigation Strategy

**Technical Risks:**
- Netfree compatibility: all server-side API calls enforced from architecture day one. Not a retrofit.
- Hebcal sunset calculation: use `@hebcal/core` + Hebcal API. Never hardcode Friday hours.
- WhatsApp Business API: 360dialog preferred for Israeli market; Twilio as fallback.

**Market Risks:**
- Cold start (no listings): categorical coverage requirement is a hard gate before any city launch. Zero-results dashboard drives proactive supply recruitment.
- Low paid conversion: free tier is genuinely useful (one image, permanent listing). Paid tier (Phase 3) sells visibility and portfolio depth, not basic presence. Delaying billing to Phase 3 means ~5 months to first revenue — validate user demand in Phases 1–2 before monetizing.

**Resource Risks:**
- Phase 1 admin review is manual. If listing volume exceeds ~20/day before Phase 2 OCR assist is live, add a second reviewer — do not skip the human review step.

---

## User Journeys

### Journey 1 — Business Owner: First Listing (Success Path)

**Rivka, nail technician, Bnei Brak. She has been running her salon from home for three years.**

She hears about baatra from a neighbor. Skeptical — she tried Easy, it cost ₪350/month, and she never knew if anyone from her community saw it. She opens baatra on her filtered browser. The registration form asks for: business name, service category, city, neighborhood, phone number, one image, hours. Five minutes. Free. She submits.

She gets a WhatsApp message: "Your listing is under review. You'll hear back within 24 hours." The next day: "Your listing is live."

She doesn't think about it. Two weeks later, her phone rings. "מאיפה מצאת אותי?" — "ב-baatra." That's the moment. She tells her sister that evening.

**Requirements revealed:** Registration form (web), WhatsApp confirmation flow, human review queue, approval notification, listing live page, phone tap tracking.

---

### Journey 2 — Business Owner: WhatsApp Onboarding Variant

**Bracha, seamstress, Elad. She doesn't use a computer. Her whole life runs through her phone.**

She sees a forwarded message in a neighborhood group: "List your business on baatra — free, by WhatsApp." She sends a WhatsApp message to the baatra number. The bot responds with a sequence: category? city? neighborhood? phone? image? hours?

She answers each question, sends a photo of her work. The bot confirms: "תודה, הרישום שלך בבדיקה." Twenty-four hours later: "הרישום שלך פעיל." She never opened a browser.

**Requirements revealed:** WhatsApp bot onboarding flow, structured question sequence, image receipt via WhatsApp, same review queue as web path, same approval notification.

---

### Journey 3 — Community Member: Searcher (Success Path)

**Chana, mother of four, Bnei Brak. It's Thursday afternoon. She needs a cleaning woman for Friday.**

She opens baatra. Selects city: Bnei Brak. Types: "ניקיון." She sees 7 results — names, neighborhoods, phone numbers, hours, one image each. She filters: "open now." Three remain. She taps the phone number on the second listing. It calls directly.

She doesn't know what baatra is. She doesn't care. She found someone, called her, and she's coming Friday.

**Requirements revealed:** City selector, category/text search, listing card (name, neighborhood, hours, image, call button), "open now" filter, phone tap event logging, direct call on tap (no intermediate screen).

---

### Journey 4 — Community Member: Zero Results (Edge Case)

**Miriam, Modi'in Illit. She needs a caterer for a Shabbaton next month.**

She opens baatra, selects Modi'in Illit, types "קייטרינג." Zero results. A message appears: "לא מצאנו עדיין עסקים בקטגוריה זו בעירך. אנחנו עובדים על זה — רוצה שנעדכן אותך כשיתווספו?" She taps "כן" and enters her phone number.

Behind the scenes: the system logs `{category: "catering", city: "Modi'in Illit", timestamp}`. This populates the zero-results dashboard in the admin panel. The admin sees it Monday morning: catering in Modi'in Illit has had 4 searches this week with no results. That's a recruitment task, not a statistic.

**Requirements revealed:** Zero-results message with notify opt-in, phone/contact capture for notify list, zero-results event logging with category + city, admin dashboard showing unmatched searches by category/city (sorted by frequency), future notification trigger when a matching listing goes live.

---

### Journey 5 — Admin Reviewer (Internal Team, Phase 1)

**Yafit, Sunday morning. 6 new listings pending review.**

She opens the admin panel. She sees a queue: business name, category, city, submitted timestamp, image thumbnail. She clicks the first: a cleaning service in Bnei Brak. She sees the full listing — name, phone, hours, neighborhood, image. She checks: does the image contain people? Does the service match the category? Is the phone number real-looking?

She clicks Approve. The business owner gets a WhatsApp message. She moves to the next.

The fifth listing: an image that looks like it might contain a person in the background. She clicks Reject with a note: "התמונה מכילה אנשים — אנא שלחי תמונה של המוצר או העסק בלבד." The owner gets the message and can resubmit.

**Requirements revealed:** Admin review queue (sortable by date), listing detail view with image, approve/reject actions, reject with free-text reason, WhatsApp notification on approve and reject, resubmit flow for rejected listings. Phase 2: AI pre-filter flags potentially problematic images before human review.

---

### Journey Requirements Summary

| Capability Area | Revealed By |
|----------------|-------------|
| Web registration form | Journey 1 |
| WhatsApp onboarding bot | Journey 2 |
| Human review queue + approve/reject | Journeys 1, 2, 5 |
| Listing live page (searchable) | Journeys 1, 3 |
| City + category search, open-now filter | Journey 3 |
| Phone tap — direct call, event logged | Journey 3 |
| Zero-results message + notify opt-in | Journey 4 |
| Zero-results admin dashboard | Journey 4 |
| Admin panel with queue + detail view | Journey 5 |
| WhatsApp notifications (confirm, approve, reject) | Journeys 1, 2, 5 |
| Self-serve edit dashboard | Success Criteria |

---

## Domain-Specific Requirements

### Compliance & Community Standards

- **Netfree/Etrog technical constraint:** All external API calls must be server-side only. No browser-to-external-API communication. This applies to WhatsApp API, Stripe, image processing, and any future third-party integrations.
- **Images of people forbidden:** Enforced at three layers — Terms of Service (stated at onboarding), AI pre-filter (Phase 2), and human review (Phase 1+). Images must show products, work samples, or business premises only.
- **Category compliance:** Business categories and individual listings must conform to community standards. Admin review is the enforcement mechanism. ToS and admin guidelines must define rejection criteria explicitly.
- **Full SEO, open indexing:** robots.txt is open to all crawlers. Every business listing page includes Schema.org `LocalBusiness` structured data, Hebrew meta description, and Open Graph tags for WhatsApp sharing. Haredi users access the internet from multiple contexts (home filtered WiFi, workplace, mobile data) — blocking crawlers would exclude baatra from general search results and AI search surfaces (Google AI Overviews, Perplexity). Word of mouth and WhatsApp are distribution channels, not SEO replacements.

### Privacy & Data

- **Listing data:** Business owners voluntarily submit personal data (name, phone, neighborhood) for the explicit purpose of being found by community members on filtered internet. Data use must be limited to this purpose.
- **Searcher notify opt-in:** Phone numbers collected in the zero-results notify flow require explicit consent, clear purpose statement, and minimal retention. Must not be used for any other purpose.
- **No data sold or shared:** Listing contact data is not shared with third parties, not used for advertising targeting, not sold.

### Technical Constraints

- **Hebrew RTL:** Full right-to-left layout is a first-class requirement, not a post-build adaptation. All UI components, forms, search, and admin panels must be RTL-native.
- **WhatsApp Business API:** Server-side integration only. Bot conversation flow must handle image receipt, structured question sequences, and outbound notification messages.
- **Payment stack:** Stripe for subscription billing (supports Israel since 2022). iCount for Israeli-compliant tax invoice generation. Tranzila/Cardcom remain valid alternatives if Stripe integration is blocked.
- **Performance:** Pages must load acceptably on consumer-grade filtered internet connections. Heavy image optimization required — listing images must be compressed and served efficiently.

### Risk Mitigations

- **Netfree approval not yet confirmed at launch:** Honest caveat in public-facing content until official badge is received. Badge placement in footer once confirmed.
- **Inappropriate content submission:** Three-layer defense (ToS + AI pre-filter + human review) documented in PRFAQ. Admin rejection flow with explicit reason enables resubmission rather than silent failure.
- **Cold start (zero listings in a city):** Hard requirement — categorical coverage minimum must be met before any city is opened to searchers. Zero-results dashboard drives proactive recruitment.

---

## Functional Requirements

> FRs are the capability contract for the product. Phase 1 FRs are the MVP delivery commitment. Phase 2 FRs are committed for Months 3–4. Phases 3–4 FRs will be defined in future PRD iterations.

### Phase 1 — MVP

#### Business Registration & Onboarding

- **FR1:** Business owner can register a listing via web form without creating an account
- **FR2:** Business owner can register a listing via WhatsApp bot (structured Q&A flow)
- **FR3:** Business owner can submit one image during registration (web or WhatsApp)
- **FR4:** Business owner receives a WhatsApp confirmation message immediately on submission
- **FR5:** Business owner receives a WhatsApp notification when their listing is approved
- **FR6:** Business owner receives a WhatsApp notification with a free-text reason when their listing is rejected
- **FR7:** Business owner can resubmit a rejected listing (via web or WhatsApp)

#### Listing Management

- **FR8:** Business owner can update name, phone, hours, neighborhood, and service description via self-serve dashboard
- **FR9:** Listing displays: business name, category, city, neighborhood, phone number, hours, and one image
- **FR10:** Listing displays auto-calculated Erev Shabbat closing time (derived from sunset via `@hebcal/core`, not manually entered)
- **FR31:** Business owner can set a per-business Erev Shabbat offset in minutes (e.g., 40, 60, or 90 minutes before sunset)

#### Search & Discovery

- **FR11:** Community member can search by city and category
- **FR12:** Community member can filter search results to currently-open businesses only
- **FR13:** Community member can view full listing details
- **FR14:** Community member can call a business directly from the listing with a single tap (no intermediate screen)
- **FR15:** Community member sees a meaningful message when search returns zero results
- **FR16:** Community member can opt in to be notified when matching businesses appear (contact capture only — dispatch is Phase 2)

#### Admin & Content Moderation

- **FR17:** Admin can view a queue of pending listings sorted by submission date
- **FR18:** Admin can view full details of a pending listing including the submitted image
- **FR19:** Admin can approve a listing, making it immediately live and searchable
- **FR20:** Admin can reject a listing with a free-text reason, which is sent to the business owner via WhatsApp
- **FR21:** Admin can view unmatched (zero-results) searches grouped by category and city, sorted by frequency

#### Analytics & Instrumentation

- **FR22:** System records a phone-tap event each time a searcher taps the call button on a listing
- **FR23:** System records a zero-results event (category, city, timestamp) each time a search returns no listings

#### SEO & AEO

- **FR24:** Every business listing page includes Schema.org `LocalBusiness` structured data (JSON-LD), generated server-side
- **FR25:** Every page includes Open Graph tags (`og:title`, `og:description`, `og:image`) and a Hebrew meta description
- **FR26:** Every page exposes `datePublished` and `dateModified` meta values
- **FR27:** Category + city pages (e.g., `/bnei-brak/cleaning`) use answer-first content pattern: H2 poses the search question, first paragraph answers directly
- **FR28:** `robots.txt` allows all crawlers with no exclusions, AI crawlers included
- **FR39:** Homepage, category + city pages and approved business pages are pre-rendered to static HTML and re-rendered when a listing is approved, edited or removed; page content is readable without JavaScript (pre-launch requirement)
- **FR40:** Every business page and category + city page includes a short Q&A section generated from listing data, with matching `FAQPage` JSON-LD
- **FR41:** `sitemap.xml` lists all public business and category + city pages with `lastmod`

#### Platform & Compliance

- **FR29:** All calls to external APIs (WhatsApp, image storage, Shabbat times) are made server-side only — no browser-to-external-API communication
- **FR30:** All UI is in Hebrew with full RTL layout; `dir="rtl"` is applied at component level, not only on `<body>`

---

### Phase 2 — Search & AI

#### Semantic Search

- **FR32:** Community member search queries are matched against listings using vector similarity (pgvector) in addition to keyword matching — "fix a leak" returns plumbers, "sweet table" returns bakers
- **FR33:** Business listing embeddings are generated and stored when a listing is published, and regenerated when listing content changes

#### Admin OCR Assist

- **FR34:** When admin opens a pending listing that has an attached image, Claude Vision automatically pre-populates editable fields (name, category, phone, hours) from the image
- **FR35:** Admin can review and override any pre-filled field before approving; all fields remain editable regardless of OCR output

#### AI Modesty Pre-filter

- **FR36:** On image upload, system runs an AI modesty pre-filter and flags images that may contain people
- **FR37:** AI flag surfaces a visible warning on the admin review page but does not auto-reject — human approval is always required before any listing goes live

#### Zero-results Notification Dispatch

- **FR38:** When a new listing is approved, system sends a WhatsApp notification to all opted-in searchers whose saved `{category, city}` matches the new listing

---

## Non-Functional Requirements

> NFRs define how well the system must perform, not what it must do. Only categories that materially affect baatra are included.

### Performance

- **NFR-P1:** Page LCP (Largest Contentful Paint) < 2.5 seconds on a standard connection; must be validated on an actual Netfree-filtered connection before Phase 1 launch — filtered connections can be slower than standard broadband
- **NFR-P2:** Search results appear within 2 seconds of the request: the search API responds in under 1 second and the page needs a single API call for its initial data (no request waterfall)
- **NFR-P3:** All listing images stored in Supabase Storage and served via its built-in Cloudflare CDN. Maximum uploaded image size: 2MB; served size target: < 300KB
- **NFR-P4:** Admin review queue loads within 3 seconds for up to 200 pending listings

### Security

> Three distinct access surfaces — internal team, business owner, and public searcher — each with separate auth rules.

- **NFR-S1:** Admin panel (`/admin/*`) is accessible only to authenticated internal team members (Yafit + designated reviewers) — no public access, no business owner access
- **NFR-S2:** Business owner self-serve dashboard is access-controlled per listing — a business owner can only view and edit their own listing, not others
- **NFR-S3:** All public pages (search, listing detail, category pages) require no login — open access by design
- **NFR-S4:** All data in transit uses HTTPS (TLS 1.2+). Supabase handles encryption at rest
- **NFR-S5:** Phone numbers in the zero-results notify list are not exposed in any public-facing page, API response, or log
- **NFR-S6:** WhatsApp Business API keys, Supabase keys, and AI API keys are server-side environment variables only — never shipped to the browser
- **NFR-S7:** Image upload accepts only `image/jpeg` and `image/png`. File type validated server-side, not only by file extension

### Scalability

- **NFR-SC1:** Phase 1 target load: up to 500 concurrent searchers and 150 active listings per city. Architecture must not require re-platforming to reach 5× this
- **NFR-SC2:** Supabase free/pro tier is sufficient through Phase 2. Scaling trigger: evaluate upgrade when listings exceed 5,000 or daily active users exceed 2,000
- **NFR-SC3:** Adding a new city requires only a data operation (city record + listings) — no code deployment required

### Accessibility

- **NFR-A1:** WCAG 2.1 AA compliance on all public-facing pages
- **NFR-A2:** Text size adjustable via user preference. Minimum base font: 16px
- **NFR-A3:** All interactive elements have minimum touch target size of 44×44px (primary use case is a browser on a phone)
- **NFR-A4:** RTL layout is component-native using CSS logical properties (`margin-inline-start`, etc.) — not achieved via CSS overrides on top of LTR components

### Reliability

- **NFR-R1:** Target uptime: 99.5% monthly (frontend host, NestJS host and Supabase SLAs; hosting providers to be chosen)
- **NFR-R2:** WhatsApp notification failure (360dialog or Twilio outage) must not block listing approval — admin can approve; notification is retried asynchronously
- **NFR-R3:** If hebcal/API is unavailable, listing page shows static business hours only — no error state shown to the searcher, no page failure

### Integration

- **NFR-I1:** All external integrations (WhatsApp, Claude API, hebcal) are called server-side only — the browser makes zero direct calls to external services
- **NFR-I2:** Stripe and iCount integrations are Phase 3 only — no payment infrastructure in Phase 1 or Phase 2 codebase
- **NFR-I3:** WhatsApp webhook endpoint validates incoming message signatures before processing any inbound message
