# Taskplane Backlog

> **Note (2026-12-13):** written for the earlier Next.js + Vercel plan. The stack is now React (Vite) + NestJS; see the Technical Stack section of `Docs/Technical Specification.md`. Kept as a historical record.

| Backlog ID | Packet ID | Status | Notes |
|------------|-----------|--------|-------|
| BL-001 | TP-002 | Done | Foundation split delivered as the standalone scaffold task: Next.js App Router shell, RTL/Tailwind baseline, server-only Supabase helpers, initial `listings` migration, and Vercel deployment notes. |
| BL-002 | TP-003 | Done with follow-up | Anonymous `/register` flow delivered with Hebrew RTL UX, server-side validation, private `listing-images` storage uploads, and pending listing creation. Follow-up: run the manual live Supabase verification checklist once real `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` credentials are available in a configured environment, and later add admin-side translation from private image paths to reviewable URLs. |
| BL-003 | TP-004 | Done | Internal `/admin/review` and `/admin/review/[listingId]` review flows now use server-side auth backed by an allowlisted reviewer identity list, shared team password, and short-lived signed session cookies. Pending queue thumbnails and detail images use signed Supabase Storage URLs so private object paths stay hidden. |
| BL-004 | TP-005 | Done | Admin approval/rejection now updates listing state server-side, exposes approved listings through the public data layer, and uses a generic server-side notification webhook boundary with sanitized failure logging plus a bounded timeout so downstream delivery never blocks the admin success flow. |
