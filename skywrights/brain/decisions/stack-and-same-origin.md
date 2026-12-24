---
type: decision
title: React (Vite) + NestJS on one origin, browser never calls outside
description: Read before you add a dependency, an external service, or anything the browser fetches.
files: server/src/directory-app.ts; web/src/discovery-api.ts; package.json
sources: c416d8b; Docs/Technical Specification.md; Docs/bmad/prd.md; plans/discovery/spec.md; plans/listing-moderation/spec.md
---
Decision (c416d8b, 2026-12-13): the product is a plain React (Vite) single page with
a NestJS backend. It replaced an earlier Next.js App Router / Server Actions / Vercel
plan. Older material still mentions Next.js: the research doc and
`Docs/taskplane-tasks/` carry a historical note, and the discovery map calls the
taskplane notes "the superseded benchmark". Do not take stack advice from them.

Why the browser talks only to our own server: Netfree and Etrog filter Haredi home
internet at DNS/proxy level, and the PRD makes "all third-party calls server-side
only" a compliance requirement (PRD Domain-Specific Requirements; Technical
Specification, Architecture Principle). WhatsApp, Supabase, Claude, hebcal and
payments are all to be called from NestJS. The listing-moderation journey test checks
that every browser request and every server socket stays on loopback.

Same origin: NestJS serves the built SPA and the API from one host, so no CORS
and no second domain. `npm start` serves both on 127.0.0.1:3000.

Choices from the discovery spec that keep the app small:
- One npm package with sibling folders `server/`, `web/`, `shared/`, no workspaces.
- Standard `URLSearchParams`, `fetch`, `sessionStorage`, native HTML controls and
  `Intl` instead of routing, state, parsing or timezone libraries.
- `@hebcal/core` is the one calendar dependency, used on the server only.
The listing-moderation plan added no dependency at all: multipart via
`@nestjs/platform-express` (multer), SHA-256 and `timingSafeEqual` from `node:crypto`,
CRC from `node:zlib`, storage from `node:sqlite`. Adding a package is a decision a
plan must justify; versions in `package.json` are pinned exactly.

Not built yet, still planned in the docs (README "Pending launch work"): Supabase,
live WhatsApp, accounts, tracking, payments, server-side pre-render and SEO tags.
The Technical Specification says public pages must be pre-rendered before launch
because crawlers and WhatsApp previews do not run JavaScript.
