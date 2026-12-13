---
stepsCompleted: [1, 2]
inputDocuments: []
workflowType: 'research'
lastStep: 1
research_type: 'technical'
research_topic: 'Tech stack validation for baatra Haredi business directory'
research_goals: 'Verify each component of the proposed stack is the correct choice for this product — a Haredi-community business directory with Netfree/Etrog filter compatibility, Israeli market, Hebrew/RTL support, WhatsApp-first onboarding, and server-side-only API architecture'
user_name: 'yafit'
date: '2026-04-30'
web_research_enabled: true
source_verification: true
---

# Research Report: technical

> **Note (2026-12-13):** written for the earlier Next.js + Vercel plan. The stack is now React (Vite) + NestJS; see the Technical Stack section of `Docs/Technical Specification.md`. Kept as a historical record.

**Date:** 2026-04-30
**Author:** yafit
**Research Type:** technical

---

## Research Overview

[Research overview and methodology will be appended here]

---

## Technical Research Scope Confirmation

**Research Topic:** Tech stack validation for baatra — Haredi business directory  
**Research Goals:** Verify each component of the proposed stack is the correct choice for this product — a Haredi-community business directory with Netfree/Etrog filter compatibility, Israeli market, Hebrew/RTL support, WhatsApp-first onboarding, and server-side-only API architecture.

**Technical Research Scope:**
- Architecture Analysis — server-side constraint, Netfree compatibility
- Technology Stack — current maturity, RTL/Hebrew support, Israeli market fit
- Integration Patterns — WhatsApp providers, payment APIs, AI SDK
- Performance Considerations — Vercel + Supabase at early scale
- Alternatives — flag where a better option exists for this specific context

**Research Methodology:** Current web data with rigorous source verification. All claims validated against live documentation.

**Scope Confirmed:** 2026-04-30

---

## Technology Stack Analysis

### 1. Frontend — Next.js + Tailwind CSS

**Verdict: ✅ Correct choice**

**Next.js (v16.x, April 2026)**  
Next.js Server Components are the ideal architecture for this product. All data fetching happens server-side by default, which satisfies the non-negotiable Netfree requirement that _the browser must never call external APIs directly_. The `Browser → Next.js Server → external API` flow is the default pattern for App Router page components. The `server-only` package can enforce this at compile time, preventing accidental client-side leakage.  
_Source: https://nextjs.org/docs/app/getting-started/server-and-client-components_

**Tailwind CSS (v4.x, April 2026)**  
Tailwind has native RTL support via `rtl:` and `ltr:` conditional variants. Setting `dir="rtl"` on the `<html>` element activates these variants automatically, allowing the same component to render correctly in both Hebrew (RTL) and any future LTR language. No separate CSS file or third-party plugin is needed.  
Example: `<div class="ltr:ml-3 rtl:mr-3">` renders correct margin in both directions.  
_Source: https://tailwindcss.com/docs/hover-focus-and-other-states#rtl-support_

**No concerns identified.**

---

### 2. Backend — Next.js API Routes + Server Actions

**Verdict: ✅ Correct choice**

Next.js Route Handlers (`app/api/*/route.ts`) and Server Actions run exclusively on the server. API secrets (Supabase URL/key, Anthropic API key, 360dialog token) never appear in the client bundle. This is the architectural guarantee that Netfree compliance requires.

There is no need for a separate Express, Fastify, or Node.js backend process. All server logic lives within the same Next.js deployment unit, which simplifies Vercel deployment and reduces infrastructure surface area.

**One note:** Use the `server-only` npm package on any file that touches secrets, to get a build-time error if it is accidentally imported into a Client Component.

**No concerns identified.**

---

### 3. Database — Supabase (PostgreSQL + pgvector)

**Verdict: ✅ Correct choice**

Supabase's pgvector extension is production-ready and well-documented. It enables vector similarity search directly inside PostgreSQL, eliminating the need for a separate vector database (like Pinecone). At baatra's expected scale (hundreds to low thousands of business listings in Year 1), this is more than sufficient.

The workflow matches exactly what the spec describes:
1. Generate an embedding from a search query server-side
2. Call a PostgreSQL function via Supabase's `rpc()` method
3. Return ranked business matches by cosine/Euclidean distance

**Confirmed implementation pattern from Supabase docs:**
```sql
create or replace function match_businesses (
  query_embedding extensions.vector(1536),
  match_threshold float,
  match_count int
) returns table (id bigint, name text, similarity float)
language sql stable as $$
  select id, name, 1 - (embedding <=> query_embedding) as similarity
  from businesses
  where 1 - (embedding <=> query_embedding) > match_threshold
  order by (embedding <=> query_embedding) asc
  limit match_count;
$$;
```
_Source: https://supabase.com/docs/guides/ai/vector-columns_

**One note:** Enable the `pgvector` extension from the Supabase Dashboard → Extensions before first deployment.

---

### 4. File Storage — Supabase Storage

**Verdict: ✅ Correct choice**

Supabase Storage is co-located with the database, simplifying the architecture. Business ad images flow from WhatsApp → Next.js server → Supabase Storage → admin review page. No CDN configuration is needed separately at Phase 1.

**One note:** Configure Row Level Security (RLS) policies on the storage bucket from day one. Images should be readable publicly (for listing display) but writable only by server-side service-role key.

---

### 5. AI — Claude Sonnet (Vision + Text)

**Verdict: ✅ Correct choice — with one model name correction**

Claude Sonnet 4.6 (released February 17, 2026) is the current production model and is the right choice for this product:
- Vision capabilities for extracting business details from Hebrew newspaper ad images
- Text capabilities for semantic search query understanding
- $3/M input tokens, $15/M output tokens — cost-effective at Phase 1 volumes
- 1M token context window (in beta on API)
- Available directly via Anthropic API, Amazon Bedrock, and Google Vertex AI

**⚠️ Correction needed in the spec:** The code example in the Technical Specification uses the model ID `claude-sonnet-4-6` — this is an older model. The current correct model ID is **`claude-sonnet-4-6`**.

```typescript
// Current correct model ID:
model: 'claude-sonnet-4-6',
```
_Source: https://www.anthropic.com/claude/sonnet_

---

### 6. Shabbat Times — `@hebcal/core` + Hebcal API

**Verdict: ✅ Correct choice**

`@hebcal/core` is actively maintained (v6.3.3, last published April 23, 2026), has 33,000+ weekly npm downloads, and targets both browser and server-side Node.js. The TypeScript-native implementation (since 2024) integrates cleanly with Next.js.

**Important version note:** v6 (October 2025) dropped CommonJS support and Node.js 16.x support. Ensure Node.js 18+ is used in the Vercel runtime (Vercel's default is Node.js 20, so this is satisfied automatically).

The Hebcal REST API is free, supports latitude/longitude, and the `b` parameter controls candle-lighting minutes before sunset — matching the spec's `minutesBefore` configurable field exactly. The API is HTTP/HTTPS, supports caching, and is appropriate for server-side use.

**No concerns identified.** This is the only correct approach for this product. Hardcoding Friday hours would be wrong.  
_Source: https://www.npmjs.com/package/@hebcal/core, https://www.hebcal.com/home/197/shabbat-times-rest-api_

---

### 7. WhatsApp — 360dialog (preferred) or Twilio

**Verdict: ✅ 360dialog is the correct choice for Israel**

360dialog is an official Meta Business Solution Partner, processes 1.5+ billion messages monthly, has onboarded 100,000+ businesses, and operates 24/7 direct support backed by Meta partnership. The onboarding for WhatsApp Business API is fully self-service.

360dialog is specifically the right choice over Twilio for the Israeli market because:
1. It is widely used by Israeli tech companies building WhatsApp-first products
2. Its direct Meta BSP status means shorter approval timelines and no intermediary
3. Its developer API documentation is clear and well-structured

Twilio is a valid fallback but adds a BSP intermediary layer and is primarily positioned for US/EU markets.

**No concerns identified.**  
_Source: https://www.360dialog.com_

---

### 8. Payments — Stripe + iCount

**Verdict: ⚠️ CRITICAL ISSUE — Stripe is NOT available in Israel**

**This is the most significant finding of this research.**

Stripe's official global availability page lists approximately 45 supported countries. **Israel is not among them.** An Israeli business cannot create a Stripe merchant account or accept payments through Stripe natively.

_Source: https://stripe.com/global — confirmed April 30, 2026_

**Recommended replacement for the subscription payment layer:**

| Option | Notes |
| :--- | :--- |
| **Tranzila** | Most widely used Israeli payment gateway. Supports recurring billing, credit cards (Visa/MC/Amex/Isracard), and has a developer API. Trusted by major Israeli businesses. |
| **Cardcom** | Israeli payment gateway with subscription support, VAT invoice integration, and REST API. Used broadly in Israeli SaaS. |
| **PayPal** | Works in Israel for accepting payments, though less popular for B2B subscriptions. |

**Revised payment stack recommendation:**  
`Tranzila or Cardcom` (subscription billing) + `iCount` (Israeli tax invoice generation)

iCount (`apiv3.icount.co.il`) remains the correct choice for generating Israeli tax invoices (חשבונית מס קבלה). It integrates with Israeli payment gateways and is the standard tool for automated Israeli invoicing.

**Action required:** Remove Stripe from the Technical Specification. Replace with Tranzila or Cardcom for subscription management. This must be resolved before any payment functionality is built.

---

### 9. Hosting — Vercel

**Verdict: ✅ Correct choice — with one latency consideration to monitor**

Vercel is the natural and correct hosting platform for Next.js. It handles automatic deploys, preview environments, edge CDN, and serverless function scaling with no configuration. The Fluid Compute model (March 2026) reduces cold starts and improves concurrency for I/O-bound functions, which is exactly what API route handlers are.

**One note to monitor:** Vercel's default function region is `iad1` (Washington D.C., USA). For Israeli users, this adds ~150–200ms round-trip latency to server-side API calls. This is acceptable at Phase 1. If latency becomes a concern at scale, the function region can be changed to a closer region (e.g., `fra1` Frankfurt, ~60ms from Israel) via Vercel project settings.  
_Source: https://vercel.com/docs/functions_

**No blocking concerns at Phase 1.**

---

### 10. Monitoring — Basic logging initially

**Verdict: ✅ Correct decision for Phase 1**

Vercel provides built-in function logs and the Observability tab for function metrics (invocations, GB-hours, latency) at no additional cost. This is sufficient for Phase 1.

When moving to Phase 2 (semantic search, OCR), consider adding structured logging. Good options when the time comes: **Axiom** (has a Vercel integration), **Sentry** (error tracking + performance).

---

## Summary — Stack Validation Results

| Component | Verdict | Notes |
| :--- | :--- | :--- |
| Next.js + Tailwind CSS | ✅ Correct | RTL via `rtl:` variant. Server Components enforce server-side-only calls. |
| Next.js API Routes + Server Actions | ✅ Correct | All secrets stay server-side. Required for Netfree. |
| Supabase (PostgreSQL + pgvector) | ✅ Correct | Enable pgvector extension before first deploy. |
| Supabase Storage | ✅ Correct | Set RLS policies on storage bucket from day one. |
| Claude Sonnet | ✅ Correct — fix model ID | Change `claude-sonnet-4-64` → `claude-sonnet-4-6` in spec. |
| `@hebcal/core` + Hebcal API | ✅ Correct | Requires Node.js 18+ (Vercel default is 20, so satisfied). |
| 360dialog | ✅ Correct | Preferred over Twilio for Israel. Official Meta BSP. |
| **Stripe** | **❌ Not available in Israel** | **Replace with Tranzila or Cardcom. Critical — must fix before building payments.** |
| iCount | ✅ Correct | Standard Israeli tax invoice tool. Keep. |
| Vercel | ✅ Correct | Monitor region latency. Acceptable at Phase 1. |
| Basic logging | ✅ Correct | Add Axiom or Sentry at Phase 2. |

### Required Actions

1. **[CRITICAL]** Replace Stripe with **Tranzila** or **Cardcom** for subscription payment processing. Stripe is not available to Israeli merchants.
2. **[Minor]** Update the Claude model ID in the spec code example from `claude-sonnet-4-6` to `claude-sonnet-4-6`.
3. **[Ops]** Enable `pgvector` extension in Supabase dashboard before first deploy.
4. **[Security]** Set Supabase Storage RLS policies on the image bucket from day one.

**Research completed:** 2026-04-30

