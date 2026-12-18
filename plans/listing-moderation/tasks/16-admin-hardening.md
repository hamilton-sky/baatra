# Order outbox rows by creation and answer admin authentication before body parsing

Type: task
Status: open
Blocked by: 03, 07
Test first: yes
Level: 3
Builder: backend
Reviewer: security
Touches: server/src/moderation/registry.ts, server/src/directory-app.ts, server/src/moderation/admin.guard.ts, server/src/moderation/admin.module.ts, server/test/registry-order.test.ts, server/test/admin-auth-order.test.ts

Two defects an independent review found after tickets 03 and 07 passed. Neither ticket's own tests saw them; the plan's acceptance suite does.

1. **Outbox order.** `Registry.queue` builds outbox ids with random bytes, but `Registry.due` says "oldest id first" and the acceptance suite reads the outbox with `ORDER BY id`. Intents created in the same millisecond come out in random order, so a `submitted` intent can sort after the `approved` one. Make outbox ids sort by creation order (a time prefix plus a per-process counter, or any scheme that is strictly increasing across restarts), keep the `out-` prefix, and keep every id unique.
2. **Authentication after body parsing.** A syntactically invalid JSON body sent to any `/api/admin` route is rejected by the body parser before `AdminGuard` runs, so an unauthenticated caller gets Nest's default 400 without `Cache-Control: no-store` instead of 401 or 403. Authenticate (and set `no-store`) for every `/api/admin` request before any body is parsed. A valid admin sending a malformed body to a route that reads a body gets 400 with `no-store`.

Dispatcher isolation: every test in this ticket's new test files that starts the app passes `dispatchIntervalMs: 0` (spec.md § Interfaces, `DirectoryOptions`).

## Not in this ticket

- The approve and reject routes (ticket 08) and any change to `admin.controller.ts`.
- Rate limiting of wrong tokens.

## Done when

- `server/test/registry-order.test.ts` (new) passes with tests named `outbox rows created in the same millisecond list in creation order` and `outbox ids stay unique and sorted across a reopened database`.
- `server/test/admin-auth-order.test.ts` (new) passes with tests named `a malformed json body without a token answers 401 with no-store`, `a malformed json body with a non-admin token answers 403 with no-store` and `a malformed json body with an admin token answers 400 with no-store`. The last one posts to a route that exists today (the review queue or a listing detail answers 404 or 200 without reading a body, so post to a path under /api/admin that the guard covers and assert the status is not 401 or 403 and the header is present).
- Every app these tests start sets `dispatchIntervalMs: 0`.
- All existing tests and the nine existing acceptance criteria still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/registry-order.test.js
exit 0
prints outbox rows created in the same millisecond list in creation order
$ node --test server/dist/server/test/admin-auth-order.test.js
exit 0
prints a malformed json body without a token answers 401 with no-store
$ node -e "const fs=require('node:fs');for(const f of ['registry-order','admin-auth-order']){if(!fs.readFileSync('server/dist/server/test/'+f+'.test.js','utf8').includes('dispatchIntervalMs: 0'))process.exit(1)}console.log('dispatcher timer off in tests')"
exit 0
prints dispatcher timer off in tests
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- spec.md § Interfaces (HTTP table), § Decisions (Admin identity), § Edge cases
- `server/src/moderation/registry.ts` (`queue`, `due`, `newId`), `server/src/moderation/admin.guard.ts`, `server/src/directory-app.ts`
