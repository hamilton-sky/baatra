---
type: area
title: Stored data (directory.json and the SQLite registry)
description: Read before you change how listings, images or notifications are stored or read.
files: server/data/directory.json; server/src/directory.data.ts; server/src/moderation/db.ts; server/src/moderation/migrations.ts; server/src/moderation/registry.ts; server/src/directory.service.ts
sources: plans/discovery/spec.md; plans/listing-moderation/spec.md; plans/listing-moderation/map.md; plans/listing-moderation/followups.md; README.md
---
There are two stores, and search merges them.

1. `server/data/directory.json`: the read-only seed of cities and the old
   synthetic listings. It is read and validated on every request, no cache
   (discovery spec decision), so an atomic file replace shows on the next request.
   It is the only source of cities. Bad UTF-8 or bad data fails closed with 503.
2. The registry: a `node:sqlite` database for registered listings, their images,
   the notification outbox and captured notifications. File from
   `DIRECTORY_DB_FILE`; unset means `:memory:` with one warning. The default is
   memory on purpose, so the existing tests and discovery acceptance (which set no
   database) do not leak approved rows between runs (spec, "Default storage").
   Trap: `DIRECTORY_DB_FILE=` (empty) is not treated as unset; SQLite opens a
   private temporary database and no warning is printed (followups 12).

How they meet (spec, "Reconciling the JSON directory"): search returns fixture rows
first, then approved registry rows of that city by approval time. The fixture was
not imported into SQLite, because the old tests pin per-request JSON reads.
A registered listing whose city disappears from the JSON is not searchable and its
detail is 404.

Rules of the registry:
- All SQL lives behind the `Registry` class (`registry.ts`), because `node:sqlite`
  is a release candidate. Its method shapes are a contract other tickets used.
- Each state change is one `BEGIN IMMEDIATE` transaction (`db.ts`, `immediate`):
  a listing and its image and its outbox row commit together, or not at all.
  Two admins deciding at once: one wins, the other gets 409.
- Images are BLOBs in `listing_images`, not files, so no orphan files. Queue
  queries never select the blob; `hasImage` is an `EXISTS` subquery.
- Column names follow Epic 1 Story 1.1 (`business_name`, `hours_open`,
  `erev_shabbat_offset_minutes`, `submitter_phone`, ...) so a later Supabase port
  keeps the schema.
- Outbox ids are `out-` + fixed-width hex milliseconds + counter, so `ORDER BY id`
  is creation order (ticket 16). Random ids broke ordering once.
- Times are ISO 8601 UTC strings taken from `options.now()`.
- WAL is set for file databases only (`:memory:` ignores it); a read-only
  `node:sqlite` connection can read the file while the app runs (map.md).

Known gaps (followups.md, 03): `markSent`/`markFailed` have no `status = 'pending'`
guard, `capture` is not idempotent at SQL level, and there is no CHECK on the
offset column. Changing the schema: [how-to](../how-to/change-the-database-schema.md).
