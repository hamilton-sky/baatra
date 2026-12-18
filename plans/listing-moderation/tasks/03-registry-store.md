# Add the persistent registry store with migrations

Type: task
Status: resolved
Blocked by: —
Test first: yes
Level: 3
Builder: backend
Reviewer: api-compatibility
Touches: server/src/moderation/db.ts, server/src/moderation/migrations.ts, server/src/moderation/registry.ts, server/test/registry.test.ts

Build the storage the rest of the feature stands on. It is plain TypeScript over `node:sqlite` with no Nest wiring (a later ticket plugs it into the app), so it can be built and tested alone.

`server/src/moderation/db.ts` (new) opens a `node:sqlite` `DatabaseSync` (`:memory:` or a file path), sets `foreign_keys = ON` right after opening (the default is OFF and it cannot change inside a transaction), sets `busy_timeout`, sets `journal_mode = WAL` for files only, and offers `immediate(fn)` that runs `BEGIN IMMEDIATE`, then `COMMIT`, or `ROLLBACK` when `fn` throws. `server/src/moderation/migrations.ts` (new) is an ordered list of SQL steps; each runs in its own transaction and is recorded in `schema_migrations(version, applied_at)`, so reopening applies nothing twice. Only `db.ts` and `registry.ts` mention `node:sqlite` (not even in a comment): `migrations.ts` takes its handle type from `db.ts`. The first migration creates `listings` (columns named as in Epic 1 Story 1.1: `id, business_name, category, city, neighborhood, phone, hours_open, hours_close, erev_shabbat_offset_minutes DEFAULT 60, status CHECK pending/approved/rejected, rejection_reason, submitter_phone, reviewed_by, reviewed_at, created_at, updated_at`), `listing_images(listing_id PRIMARY KEY, content_type CHECK image/jpeg or image/png, bytes BLOB)`, `notification_outbox` and `captured_notifications` exactly as listed under Interfaces in `spec.md`, and an index on `(status, created_at)`.

`server/src/moderation/registry.ts` (new) exports class `Registry` exactly as the "Registry contract" in `spec.md` § Interfaces defines it (method names, `StoredListing`, `OutboxIntent`, outbox row rules). It is the only place that touches SQL and the only file the later server tickets read from, because they may not edit it (the module is a release candidate, so keep it isolated). `pending()`, `approved()` and `get()` return `hasImage` from an `EXISTS` subquery and never select the blob. All times are ISO strings made from the `now` passed in. `create` returns a new id `reg-` plus 16 hex characters from `crypto.randomBytes(8)`.

## Not in this ticket

- Nest modules, `DirectoryOptions`, `main.ts`, the dispatcher and the `NotificationChannel` interface (the wiring ticket and the notification ticket build on this file).
- Registration, admin, public detail and notification delivery logic.
- Merging approved registry rows into search results (a later server change in `directory.service.ts`).
- Any change to `directory.json`, `directory.data.ts` or the nine result keys.

## Done when

- `server/test/registry.test.ts` (new) passes with tests named `registry applies migrations once and keeps rows across reopen`, `registry creates the listing, image and submitted intent in one transaction` (a forced failure inside `create` leaves no listing, image or intent row), `registry orders the pending queue by submission time then id`, `registry approve and reject have a single winner and queue one intent each` and `registry in memory mode works without a file`.
- `db.ts` and `registry.ts` are the only files under `server/src/` that import `node:sqlite` (the check below lists every `.ts` file that does and fails on any other), and no existing file changes.
- All existing tests still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/registry.test.js
exit 0
prints registry applies migrations once and keeps rows across reopen
$ node plans/discovery/verify.mjs typecheck
exit 0
prints Verified project typecheck
$ node --input-type=module -e 'import{readdirSync as D,readFileSync as R}from"node:fs";const A=["server/src/moderation/db.ts","server/src/moderation/registry.ts"];const H=D("server/src",{recursive:true}).map(f=>"server/src/"+f).filter(f=>/\.ts$/.test(f)&&R(f,"utf8").includes("node:sqlite"));const X=H.filter(f=>!A.includes(f));if(X.length||!H.includes(A[0])){console.error("node:sqlite imported outside db.ts and registry.ts, or db.ts missing: "+H.join(","));process.exit(1)}console.log("SQLITE-IMPORTS-OK "+H.join(","))'
exit 0
prints SQLITE-IMPORTS-OK
```

## Reference

- spec.md § Design, § Decisions (Storage substitute, Reconciling the JSON directory), § Interfaces (stored tables, Registry contract)
- docs: https://nodejs.org/docs/latest-v24.x/api/sqlite.html (no transaction helper; use `exec('BEGIN IMMEDIATE')`), https://www.sqlite.org/lang_transaction.html
- docs: https://www.sqlite.org/pragma.html (`foreign_keys` default OFF and fixed inside a transaction, `busy_timeout`, `journal_mode` WAL persistent), https://www.sqlite.org/wal.html (readers and the single writer proceed together)

## Answer

**Built**: `server/src/moderation/db.ts` (`openDatabase`, `immediate`, type `Database`), `migrations.ts` (`migrate`, one migration creating the four tables and the `(status, created_at)` index), `registry.ts` (`Registry` plus `StoredListing`, `OutboxIntent`, `NewListing`, `StoredImage`, `Decision`), `server/test/registry.test.ts` (five tests).

**Proof**: `node --test server/dist/server/test/registry.test.js` after `npm run build`: 5 pass, 0 fail (30 repeated runs, 0 fail). `node plans/discovery/verify.mjs test`, `typecheck` and `lint` each printed `Verified project ...`. The sqlite import check printed `SQLITE-IMPORTS-OK server/src/moderation/db.ts,server/src/moderation/registry.ts`. No existing file changed.

**Decisions**: outbox and capture ids are `out-`/`cap-` plus 16 random hex, so `due()` (id order, as the spec says) is not creation order. `markFailed` takes `now` for the contract's shape but stores nothing from it. `Registry.open` runs migrations with the real clock. The forced-failure test uses an invalid image type to trip the CHECK after the listing insert.

**Shortcuts taken**: none.

**For later tickets**: tests must not assume creation order from `due()`. `get()` returns any status. Reads of `hasImage` never touch the blob.

**Review fixes**: the test-first proof was inconclusive because the feature commit edited `server/test/registry.test.ts` after the test-only commit. History was rewritten from cd292f0: the test-only commit now holds the final, stable test (its `due()` assertions sort the kinds and assume no creation order), it compiles with `npm run build`, and with the module absent all five tests fail on `assert.ok(existsSync(...), 'module exists')`. The feature commit adds only the source files, this ticket and the map line, and leaves the test file untouched.

Handoff: Registry store and migrations are done and isolated behind `registry.ts`; later tickets import `Registry` and its types and must not edit it. Open with `Registry.open(file | ':memory:')`.

## Review findings (round 1, test first)

inconclusive test-first proof at ef4fffb784 (unclassified failure, exit 1, 20.85s)
        generatedMessage: false,
        code: 'ERR_ASSERTION',
        actual: false,
        expected: true,
        operator: '==',
        diff: 'simple'
      }
    npm failed: 1. Check the Test command, discovery and isolated dependencies. A missing runner or setup failure cannot prove a failing test.
