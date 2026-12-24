---
type: how-to
title: Change the SQLite schema or what the registry stores
description: Read before you add a table or column, or change a stored value or its format.
files: server/src/moderation/migrations.ts; server/src/moderation/registry.ts; server/src/moderation/db.ts; server/test/registry.test.ts; plans/listing-moderation/acceptance/story_7_local_persistence.test.mjs
sources: server/src/moderation/migrations.ts; plans/listing-moderation/spec.md; plans/listing-moderation/followups.md; plans/listing-moderation/map.md; AGENTS.md
---
The book's `plan/migration` job applies whenever stored data or a file format
changes, also in a small fix (AGENTS.md list).

How migrations work today (`migrations.ts`):
- `MIGRATIONS` is an ordered list of SQL strings. Version = index + 1.
- `migrate()` creates `schema_migrations`, then applies each step not yet recorded,
  each in its own `BEGIN IMMEDIATE` transaction, checking the version inside the lock
  so two processes opening at once apply a step once.
- The file says: "Append only: a step that has been applied is never edited."
  So add a new string at the end; never change step 1.
- `PRAGMA foreign_keys` is off by default in SQLite and can only change outside a
  transaction, so it is set right after opening (map.md).

Steps for a change:
1. Append a migration. Keep the Epic 1 Story 1.1 column style (snake_case names
   like `business_name`, `submitter_phone`) so a later Supabase port keeps it.
2. Change `Registry` only; no SQL outside `registry.ts`/`db.ts`/`migrations.ts`.
   Registry method shapes are used by the controllers and the dispatcher, so keep them
   or update every caller in the same plan.
3. Write state change and its outbox row in one transaction.
4. Prove reopen: `persistence-restart` (story 7 acceptance) checks that a reopened
   file keeps rows, images and undelivered intents and that the
   `schema_migrations` row count does not change. Add a unit test in
   `server/test/registry.test.ts` for the new step on an existing file.
5. Tests that read the database do it with `node:sqlite` in read-only mode. Only
   `notification_outbox`, `captured_notifications` and `schema_migrations` have a
   column contract for tests; listings are observed through the admin API.

Known gaps to keep in mind (not fixed, followups 03):
- No check for a database whose newest recorded version is higher than the code
  knows, so older code opens a newer schema silently.
- No CHECK on `erev_shabbat_offset_minutes` (40, 60, 90).
- `markSent`/`markFailed` update by id with no `status = 'pending'` guard.
Nothing is deployed yet (spec: "No existing data is converted"), but local demo files
made with `DIRECTORY_DB_FILE` already carry migration 1.

`directory.json` is a file format too: its shape is validated in
`server/src/directory.data.ts`, and the discovery spec defines it. Replace it
atomically (write a temp file in the same folder, then rename).
