---
type: decision
title: Local stand-ins for Supabase, admin login and WhatsApp
description: Read before you touch admin sign-in, notifications or storage, or plan to replace a stand-in with the real service.
files: server/src/moderation/admin.config.ts; server/src/moderation/admin.guard.ts; server/src/notifications/local-capture.ts; server/src/notifications/dispatcher.ts; server/src/notifications/channel.ts; server/src/moderation/registry.ts
sources: plans/listing-moderation/spec.md; plans/listing-moderation/map.md; README.md; plans/listing-moderation/followups.md
---
The listing-moderation plan swapped three launch services for local stand-ins.
The map lists them as open questions for the user to approve; nothing in the repo
records that approval.

1. Storage: `node:sqlite` instead of Supabase/Postgres. Rejected: local Postgres
   (no driver in the repo), writing into `directory.json` (no atomic multi-writer or
   migrations), Docker or Supabase CLI (not available). See [stored data](../areas/database.md).
2. Admin identity: `BAATRA_ADMINS=id:sha256hex,...`, a bearer token compared by
   digest with `crypto.timingSafeEqual` (equal-length digests, because it throws on a
   length mismatch). 401 = no credential, 403 = not an admin. Unset = nobody gets in;
   malformed = the server exits 1 at start. Rejected: cookie sessions (CSRF work), OTP
   or Google (external services). The `/admin/review` HTML shell is public and holds no
   data; only `/api/admin/*` is gated, because a browser navigation cannot send a
   bearer header. Entries with spaces after commas are rejected (followups 07).
3. Notifications: a transactional outbox written in the same transaction as the
   listing change, polled by `NotificationDispatcher`, delivered by
   `LocalCaptureChannel` into `captured_notifications`. Never a live WhatsApp send.
   Backoff 30 s doubling to 15 min, status `failed` after 10 attempts. Delivery is at
   least once, so capture is made idempotent by `outbox_id UNIQUE`. One `console.warn`
   per failed attempt that never contains a phone, body, reason, business name or
   token. A real channel is meant to go behind the `NotificationChannel` interface.

Other defaults the plan applied (map.md "Defaults applied"), each a user decision:
- Two phones: the public business `phone` and a private `submitterPhone` (WhatsApp
  updates) that is never in a public response and receives every notification.
- The image is optional; limit 2 MiB (2097152 bytes); no thumbnails, the admin queue
  shows an "has image" marker.
- Hours: one daily interval Sunday to Friday, Saturday closed.
- A rejected listing is final: no resubmit link, no resubmission (FR7 out of scope).
- No rate limit or CAPTCHA on the public form or the admin token (README Known limits).

Spec section "Conflicts between the documents" lists 13 places where PRD, epics and
Technical Specification disagree and which reading was built. Check it before you
"fix" something to match one document.
