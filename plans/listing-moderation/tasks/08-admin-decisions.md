# Add admin approve and reject with a required reason

Type: task
Status: resolved
Blocked by: —
Test first: yes
Level: 3
Builder: backend
Reviewer: security
Touches: server/src/moderation/admin.controller.ts, server/test/admin-decisions.test.ts

Extend `AdminController` with the write side of moderation (FR19, FR20, NFR-R2), behind the same guard.

`POST /api/admin/listings/:id/approve` calls `Registry.approve(id, adminId, now)`; `POST /api/admin/listings/:id/reject` takes JSON `{ "reason": string }`, trims the reason, requires 1 to 500 characters (anything else, including a missing body or whitespace only, is 400 `{ "error": "reason_required" }` and changes nothing) and calls `Registry.reject`. Results: `ok` is 200 `{ id, status }`, `not_found` is 404 `not_found`, `not_pending` is 409 `not_pending`. The registry already commits the status change and the notification intent in one transaction, so a provider outage never blocks or rolls back a decision and the controller never calls a channel. `now` is `options.now?.() ?? new Date()`. An approved listing must be returned by the very next `/api/search` and `GET /api/listings/:id`; a rejected one never is, and its reason is saved and visible to the admin detail route only. Every response sends `Cache-Control: no-store`; unauthenticated calls are 401 and non-admin tokens 403 before any lookup, so a bad token learns nothing about which ids exist. The reason text is returned nowhere public.

Dispatcher isolation: every test in this ticket's new test file that starts the app passes `dispatchIntervalMs: 0` (spec.md § Interfaces, `DirectoryOptions`) unless it tests delivery, which this ticket does not. Without it, a notification ticket built earlier would start a one second timer that flips the `pending` outbox rows these tests assert on to `sent` and reads the injected clock, which breaks the "stays pending" and clock-read-count assertions. The outage test sets `notifyOutage: () => true` for the record, but with the timer off no delivery is attempted, which is what the "intents remain pending" assertion needs.

## Not in this ticket

- The admin web page with the reason textarea and buttons.
- Resubmission, editing a listing, un-publishing an approved listing or deleting.
- Delivering the notification (the dispatcher is a separate ticket); tests read the `notification_outbox` rows.

## Done when

- `server/test/admin-decisions.test.ts` (new) passes with tests named `approve publishes immediately to search and detail and removes the listing from the queue`, `approve and reject answer 409 for a listing that is not pending and queue no second intent`, `reject without a reason or with whitespace answers 400 and leaves the listing pending`, `reject saves the reason, keeps the listing private and queues one rejected intent with the reason`, `decisions require credentials before any lookup` and `a notification outage does not block approval or rejection`.
- The outage test runs the app with `notifyOutage: () => true` and shows both decisions succeeding while their intents remain pending.
- Every app these tests start sets `dispatchIntervalMs: 0`, so the `notification_outbox` rows they read stay `pending` and the clock is read only as asserted.
- All existing tests and the nine existing acceptance criteria still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/admin-decisions.test.js
exit 0
prints reject without a reason or with whitespace answers 400 and leaves the listing pending
$ node -e "if(!require('node:fs').readFileSync('server/dist/server/test/admin-decisions.test.js','utf8').includes('dispatchIntervalMs: 0'))process.exit(1);console.log('dispatcher timer off in tests')"
exit 0
prints dispatcher timer off in tests
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- spec.md § Interfaces (HTTP table), § Edge cases, § Decisions (Notifications)
- `server/src/moderation/admin.controller.ts` (new in this feature, from an earlier ticket), `admin.guard.ts` and `registry.ts`; the public search and detail from the public listings ticket

## Answer

**Built**: `server/src/moderation/admin.controller.ts` gains `POST listings/:id/approve` and `POST listings/:id/reject` (200 via `@HttpCode`, since Nest defaults POST to 201). `server/test/admin-decisions.test.ts` (new, six named tests, every app with `dispatchIntervalMs: 0`).

**Proof**: `node plans/discovery/verify.mjs test` exit 0, "Verified project test"; `node --test server/dist/server/test/**/*.test.js` `# pass 70 # fail 0`; admin-decisions plus admin-auth-order `pass 9 fail 0`, including "reject without a reason or with whitespace answers 400 and leaves the listing pending"; the dispatchIntervalMs check printed "dispatcher timer off in tests"; `plans/discovery/acceptance/run.mjs` printed `"failed":[]` (9 passed); lint and typecheck verified. Test-only commit failed 6 of 6 by assertion before the controller change.

**Decisions**: the reason is validated before the registry call, after the guard and pre-parse middleware, so auth and malformed JSON are answered first. A missing or non-object body counts as no reason. A missing `adminId` (guard bypassed) answers 403 rather than writing an empty `reviewed_by`.

**Shortcuts taken**: none.

**For later tickets**: ticket 11 can call both routes as specified; responses are `{id, status}`, errors `reason_required` (400), `not_found` (404), `not_pending` (409). I did not wait for `plans/listing-moderation/acceptance/run.mjs` (later tickets still open).

Handoff: Admin approve and reject are done and tested server-side; the web console (ticket 11) only needs to call them with the bearer token.
