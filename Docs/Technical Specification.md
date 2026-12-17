# baatra: Revised Business & Technical Specification

**Tagline:** The Visual Bridge to the Haredi Digital Market  
**Version:** 1 — Revised April 2026

---

## 1. Executive Summary & Business Strategy

### The Vision
To modernize the traditional Haredi local advertising ecosystem. By creating a high-trust, visual-first web directory, we bridge the gap between classic printed weeklies (e.g., *Koach HaPirsum*) and modern digital utility, while remaining strictly compliant with community standards (*Netfree/Etrog*).

### Market Pain Points

**Users:**
- No way to search physical papers
- No "Open Now" real-time status — especially critical on *Erev Shabbat*, when closing times change weekly based on sunset
- Physical papers are easily lost or outdated

**Businesses:**
- Zero measurability of print ads — no way to know if anyone saw them
- No digital footprint or analytics
- High cost for one-time print runs with no lasting value

> The measurability gap is the strongest sales argument. For the first time, a business owner gets a dashboard showing how many people viewed their listing and tapped their phone number. This is the core hook.

### Monetization Model

| Tier | Model | Notes |
| :--- | :--- | :--- |
| **Basic Presence** | **Free** | Directory listing with business details + one image. Permanent, no subscription. Open to all. |
| **Image Gallery** | ₪79/month | 2+ images beyond the first. Phase 3. |
| **Top of Category** | ₪149/month | Priority placement in category results. Priced by city — a slot in Bnei Brak (Food) is worth more than a smaller city. Phase 3. |
| **Analytics Dashboard** | Included with paid tiers | Views, phone taps, WhatsApp clicks per listing. Business owner facing. Phase 3. |

> **Removed from roadmap (Year 1):**
> - Site Builder Service — this is a consulting business, not a SaaS feature. It distracts from the core product.
> - AI Marketing Add-on — reframed as the Analytics Dashboard above. Do not sell basic reporting as an AI premium feature.

> **Pricing note:** Tier pricing should vary by city. A "Top of Category" slot in Bnei Brak (Food) is worth significantly more than the same slot in a smaller city.

---

## 2. Visual Architecture & Screen Specs

The platform is a **Web App** (optimized for Desktop/Mobile) using a "Clean-White" aesthetic to prioritize scannability and fast loading on filtered connections.

### A. The Homepage

- **City Selector:** Shown first, before search. Sets the context for everything below.
- **Central Search Bar:** Natural language input — *"Find an electrician in Bnei Brak available now."* Understands community-specific terminology (*mehadrin*, *glatt*, *chalav Yisrael*, etc.).
- **Category Grid:** Minimalist icons — Food, Fashion, Professionals, Home Services, Education.
- **Visual Highlights:** Gallery of recent graphic ads, mimicking the familiar newspaper feel.

### B. Search Results — Toggle View

**Visual Mode (Grid):** Masonry layout of ads inside uniform white cards. Shows the graphic ad the user already recognizes from their neighborhood.

**Economic Mode (Table):**

| Business Name | Category | Status | Location | Action |
| :--- | :--- | :--- | :--- | :--- |
| Shlomo Electric | Electrical | Open | Bnei Brak | Call / WhatsApp |

*Purpose:* High-speed loading for users on restricted bandwidth or strict filter profiles.

### C. Business Listing Page

- **Visual Core:** High-resolution display of the graphic ad (if exists). Clean text card if no image.
- **Floating Action Bar:** Call Now · WhatsApp · Waze — one tap, always visible.
- **Business Details:** Hours (including auto-calculated *Erev Shabbat* closing time by city and date), *Kashrut* certification, address.
- **Product Gallery:** Swipeable images of items or previous work (optional).
- **Erev Shabbat countdown:** On Friday, display a live countdown — *"Closing in 2 hours and 14 minutes"* — based on that week's sunset time. This is a habit-building killer feature.

> **Erev Shabbat hours are not a manual field.** They must be calculated automatically. Manual entry will always be wrong.
>
> **Implementation:** Use the [`hebcal`](https://github.com/hebcal/hebcal-es6) library or the free [Hebcal API](https://www.hebcal.com/home/197/shabbat-times-rest-api).
>
> ```typescript
> import { HDate, Location, Zmanim } from '@hebcal/core';
>
> function getErevShabbatClosing(cityCoords: {lat: number, lng: number}, minutesBefore = 60): Date {
>   const hdate = new HDate();
>   const location = new Location(cityCoords.lat, cityCoords.lng, false, 'Asia/Jerusalem');
>   const zmanim = new Zmanim(location, hdate, false);
>   const sunset = zmanim.sunset();
>   return new Date(sunset.getTime() - minutesBefore * 60 * 1000);
> }
> ```
>
> **`minutesBefore` is configurable per business.** Different communities close at different times — some 40 minutes before sunset, some 90. The default is 60. Let each business owner set their own offset during onboarding.

### D. Login & Settings

- **Login:** OTP  (SMS or Email).optinal  Google Auth — dependent on Netfree compatibility and community trust considerations.
- **User Preferences:**
  - Default City
  - "Community Mode" toggle — switch between commercial listings and community events
  - Text size adjustment for accessibility

---

## 3. Onboarding — How Businesses Register

### The WhatsApp Bot (Primary Channel)

Business owners send a message to a dedicated WhatsApp Business number. No web interface, no file upload, no account creation required.

**Flow A — Business has a print ad:**

```
Owner sends image →
Bot: "Got it! Here's what I found:
  Name: Shlomo Electric
  Phone: 050-1234567
  Category: Electrical

✅ Correct? Reply YES
✏️  Need to change something? Tell me what."

Owner: "YES"
Bot: "Great — your listing is pending review. You'll hear back within 24 hours."
```

**Flow B — No print ad (home business or new business):**

```
Bot: "Welcome! Do you have a newspaper ad to send? 📰
     Or should we fill in your details together? ✍️"

Owner: "Together"

Bot asks 5 questions:
1. Business name
2. City
3. Phone number
4. Category
5. Opening hours
```

**Email fallback:** A dedicated inbox (`ads@baatra.co.il`) works as an alternative for owners who prefer email. Same pipeline, same human review step.

### OCR — On the Admin Side, Not the Owner Side

When a business sends an image, it is saved to Supabase Storage and the listing is marked `pending`. OCR runs when the **admin opens the review page**, not when the owner sends the image.

This is the key architectural decision: the admin sees the image, Claude Vision has already pre-filled all the fields, and the admin just checks, corrects if needed, and clicks Approve. Two seconds of work instead of two minutes.

```
Owner sends image via WhatsApp →
Image saved to Supabase Storage →
Listing created with status: 'pending' →
Admin opens /admin/review →
Claude Vision pre-fills fields automatically →
Admin checks, corrects, approves →
Listing goes live
```

**Why this is better than owner-side OCR:**

- No failed OCR experience for the business owner. He sends a photo and waits. Done.
- The admin catches errors before they go live, not after.
- Decorative Hebrew fonts still cause 15–25% errors — but the admin handles that, not the owner.
- Phase 1 requires zero OCR code at all. Add it to the admin dashboard in Phase 2.

**Recommended rollout:**
- Phase 1: Bot Q&A only for owners. Admin reviews manually. No OCR code at all.
- Phase 2: Add Claude Vision pre-fill to the admin review page.
- Phase 3: If volume is high enough, offer OCR as a shortcut to owners too.

---

## 4. AI Implementation

### What AI Actually Does in This Product

| Feature | What it is | When to build |
| :--- | :--- | :--- |
| **Semantic search** | "Fix a leak" finds "expert plumber" | Phase 2 |
| **Admin OCR** | Claude pre-fills fields on the review page | Phase 2 |
| **Modesty pre-filter** | Flag images for human review | Phase 2 |
| **Owner-side OCR** | Shortcut for owners with existing ads | Phase 4 |
| **Intent search** | "Gift for a bride under ₪300" | Phase 4 |

### Semantic Search (pgvector)

When a user searches, the query is converted to a vector embedding and matched against stored business embeddings. This allows intent-based matching without shared keywords.

This runs entirely inside Supabase (pgvector extension) — no separate vector database service is needed at this scale.

### Content Moderation

Vision AI scans uploaded images and flags anything potentially non-compliant for human review. Important constraints:

- AI models are not trained on Haredi modesty standards specifically. They can flag explicit content reliably; they cannot reliably judge community-specific standards.
- **Human approval is always required before a listing goes live.** AI is a pre-filter only, not a decision-maker.

### What Was Removed

- **LangChain / LangGraph** — not needed. Every "agent" in this product is a plain async TypeScript function calling the Claude API. No orchestration framework required until there are multi-step stateful workflows that justify the complexity.
- **Pinecone** — replaced by pgvector inside Supabase. Saves $50–200/month and eliminates a second database to maintain.

---

## 5. Technical Stack

> **Stack decision (2026-12-13):** the product is built as a plain React (Vite) frontend with a NestJS backend, replacing the earlier Next.js full-stack plan (App Router, Server Actions, Vercel). Supabase, Claude, hebcal, WhatsApp and Stripe/iCount choices are unchanged.

| Component | Choice | Notes |
| :--- | :--- | :--- |
| **Frontend** | React (Vite SPA) + Tailwind CSS | Client-rendered. Calls only our own NestJS API. SEO head tags are injected by the backend (see SEO section). |
| **Backend** | NestJS (TypeScript, REST API) | All calls to external services (Supabase, Claude, WhatsApp, hebcal, Stripe) happen in NestJS — never from the browser. Required for Netfree compatibility. |
| **Database** | Supabase (PostgreSQL + pgvector) | Handles relational data and vector search in one service |
| **File storage** | Supabase Storage | Ad images |
| **AI** | Claude Sonnet (Vision + Text) | Via Anthropic SDK directly |
| **Shabbat times** | `@hebcal/core` + Hebcal API | Sunset calculations per city. Do not hardcode Friday hours. |
| **WhatsApp** | 360dialog or Twilio | 360dialog preferred for Israeli market |
| **Payments** | Stripe + iCount | Stripe for subscriptions; iCount for Israeli tax invoicing |
| **Hosting** | Static host/CDN for the React build + a Node host for NestJS | Provider not chosen yet. Serving both from one domain (NestJS serving the built SPA) keeps the browser on a single origin. |
| **Monitoring** | Basic logging initially | Add structured observability when agents grow in complexity |

### Admin Review Dashboard

A simple internal page at `/admin/review` is required from day one. This is where every listing gets approved before going live.

**What it shows:**
- List of pending businesses with status `pending`
- The image sent by the owner (from Supabase Storage)
- Fields pre-filled by Claude Vision (Phase 2 addition)
- Approve / Reject / Edit buttons

**Phase 1 — manual:** Admin sees the image and the answers the owner typed. Checks them, clicks Approve.

**Phase 2 — with OCR assist:** Admin opens a pending listing, Claude Vision has already pre-filled the fields from the image. Admin checks, corrects if needed, clicks Approve. The owner never sees the OCR step — it is invisible to them.

```typescript
// Called when admin opens a pending listing with an image
async function prefillFromImage(imageUrl: string) {
  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 500,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'url', url: imageUrl } },
        { type: 'text', text: EXTRACTION_PROMPT }
      ]
    }]
  });
  return JSON.parse(response.content[0].text);
}
```

This keeps the owner experience simple (send a photo, done) while giving the admin a fast review workflow.

### SEO & AEO Technical Requirements

Every page must include the following in its **initial HTML response**. Because the React app is client-rendered, NestJS serves the SPA's `index.html` and injects per-route head tags (title, meta description, Open Graph, JSON-LD) built from listing data before sending it. WhatsApp link previews and most crawlers do not run JavaScript, so these tags must never depend on client-side rendering:

- **Schema.org `LocalBusiness` JSON-LD** on every business listing page (name, category, city, neighborhood, phone, hours, image)
- **`datePublished` and `dateModified`** meta tags on all pages — required for AI citation ranking (content recency is a primary signal for ChatGPT, Perplexity, and Google AI Overviews)
- **Open Graph tags** (`og:title`, `og:description`, `og:image`) on all pages — required for WhatsApp link previews and AI social trust signals
- **Hebrew meta descriptions** on all business and category pages
- **robots.txt** open to all crawlers, including AI crawlers (e.g. `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`) — no blocking
- **sitemap.xml** listing every public business page and every category + city page, with `lastmod` from `dateModified`, regenerated when listings change

Category + city pages (e.g., `/bnei-brak/cleaning`) must be structured as answer-first content: the H1/H2 poses the search question, the first paragraph answers it directly. This is the AEO (Answer Engine Optimization) pattern required for citation by AI search tools.

No manual authoring required — all structured data and meta tags are auto-generated from listing data when NestJS serves the page.

#### Pre-rendering public pages (required before launch)

Many search and AI crawlers do not run JavaScript, so a client-rendered page would show them an empty body. The public pages are therefore **pre-rendered to static HTML** while keeping the Vite React + NestJS stack:

- **Which pages:** homepage, every category + city page (e.g. `/bnei-brak/cleaning`) and every approved business page. Search results, the owner dashboard and `/admin/*` stay client-rendered and are not indexed.
- **How:** the same React components are rendered to HTML with `react-dom/server` by a NestJS pre-render job. The HTML (body + head tags) is stored and served by NestJS; React then hydrates it in the browser, so the page still behaves as the SPA.
- **When:** a business page and the category + city pages it appears on are re-rendered when the listing is approved, edited or removed. All pages are re-rendered on each deploy and nightly (Erev Shabbat times change weekly).
- **Check:** fetching any public page with JavaScript disabled (e.g. `curl`) returns the business name, category, city, phone, hours, the answer-first copy and the Q&A section in the HTML.

#### AEO content rules

AI answer engines quote pages that state facts plainly. Every public page follows these rules, generated from listing data with no manual writing:

- **Clear factual copy:** short Hebrew sentences that state who, what, where and when (e.g. "X is a cleaning service in Bnei Brak, Ramat Elchanan neighborhood, open Sunday–Thursday 08:00–18:00"). No marketing filler.
- **Short Q&A section** on each business page and each category + city page: 3–5 questions people actually ask ("When does it close on Erev Shabbat?", "Which neighborhood is it in?", "How many cleaning services are in Bnei Brak?"), each answered in one or two sentences. Marked up with Schema.org `FAQPage` JSON-LD that matches the visible text exactly.
- **Structured data:** `LocalBusiness` (or the closest subtype, e.g. `HomeAndConstructionBusiness`) per business with `name`, `address` (city + neighborhood), `telephone`, `openingHoursSpecification`, `image`, `areaServed`; `ItemList` on category + city pages; `BreadcrumbList` on all public pages. Structured data must match what is visible on the page.
- **Freshness:** visible "last updated" date on every page, matching `dateModified`.

### Architecture Principle

The browser never calls external APIs directly. All requests flow through the NestJS API. This is not optional — it is required for the product to work on Netfree-filtered connections.

```
Browser (React SPA) → NestJS API → Claude API
                                → Supabase
                                → WhatsApp API
```

---

## 6. Netfree Approval — The Non-Technical Dependency

This is the most critical non-technical item in the roadmap.

For the product to be accessible to the Haredi market by default (not just via personal whitelists), the site must go through Netfree's rabbinic approval committee. This process:

- Takes weeks to months
- Requires review of content standards, not just image filtering
- Should be initiated at the beginning of development, not at launch

**Start this process on day one.** Everything else can be fixed after launch. A site that is not approved by Netfree cannot reach its intended audience.

**Two things that make the committee's job easier:**

1. **Terms of Service that explicitly forbid images of people.** This removes the majority of modesty concerns before a human reviewer even looks at a listing. Add this to the onboarding bot: *"Images of people are not permitted on the platform."*

2. **The Netfree approval badge.** Once approved, display it in the footer. In this market, that badge carries the same trust signal as an SSL certificate does in the general market.

---

## 7. Revised Roadmap

| Phase | Timeline | Focus |
| :--- | :--- | :--- |
| **1 — Directory** | Months 1–2 | **Foundational setup first:** React (Vite) + NestJS + Supabase project scaffold, PostgreSQL schema, RTL-native component library, deployment pipeline for the frontend and the NestJS API, Netfree submission. Then: WhatsApp bot (Q&A only), business listing page, Call/WhatsApp/Waze buttons, admin review dashboard. No AI. Validate that businesses register and users use it. |
| **2 — Search + AI** | Months 3–4 | Semantic search (pgvector), Claude Vision pre-fill on admin dashboard, AI modesty pre-filter, zero-results notification dispatch. |
| **3 — Monetization + Intelligence** | Months 5–6 | Tier 1 billing (Stripe + iCount), image gallery, top-of-category placement, analytics dashboard, community vouching. |
| **4 — AI Concierge** | Year 2 | Conversational search with RAG, intent-based search, latent category tagging, owner-side OCR shortcut. |

**Launch checklist:**
- [ ] Supabase: enable `pgvector` extension
- [ ] Install `@hebcal/core` for sunset calculations
- [ ] WhatsApp: set up sandbox number in 360dialog or Twilio
- [ ] Netfree: submit contact form with dev URL as soon as landing page is live
- [ ] Terms of Service: add explicit clause forbidding images of people

---

## 8. Competitive Advantage

- **Visual familiarity:** We show the actual ad the user already recognizes from their neighborhood paper. This is trust that generic directories cannot buy.
- **Community-first onboarding:** WhatsApp bot meets business owners where they already are. No web interface, no learning curve.
- **Measurability:** The first time a Haredi business owner can see how many people looked at their listing. This is the sales pitch.
- **Filter-native:** Designed from the ground up to work on Netfree/Etrog — not adapted after the fact.
