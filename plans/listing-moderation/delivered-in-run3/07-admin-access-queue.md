# Gate the admin routes and serve the review queue

Type: task
Status: resolved
Blocked by: 01, 12
Test first: yes
Level: 3
Builder: backend
Reviewer: security
Touches: server/src/moderation/admin.config.ts, server/src/moderation/admin.guard.ts, server/src/moderation/admin.controller.ts, server/src/moderation/admin.module.ts, server/test/admin-access.test.ts

Fill the empty `AdminModule` with the admin identity gate and the read side of moderation (FR17, FR18, NFR-S1, NFR-P4).

Identity: `admin.config.ts` parses `options.admins` (the `BAATRA_ADMINS` text, `id:sha256hex[,id:sha256hex]`, ids lowercase letters, digits and hyphens, digests 64 lowercase hex). Unset or empty means no admin can authenticate. `parseAdmins` is a pure exported function: a malformed or duplicated entry makes it throw an error whose message names the position of the bad entry and never prints a digest or a token. `AdminModule` (`admin.module.ts`, the empty shell from the wiring ticket) provides the parsed list through a factory provider that injects `'DIRECTORY_OPTIONS'` and calls `parseAdmins(options.admins)`, so the error is thrown while Nest builds its providers, before the server listens. Nest does not let that error reach the caller: it runs provider creation in `ExceptionsZone.asyncRun`, whose default teardown is `process.exit(1)` (`map.md` Decisions, Nest facts), so the server process exits with code 1 and the refusal is proven by spawning `server/dist/server/src/main.js`, never by awaiting `createDirectoryApp` in the test process (that would kill the test runner). `AdminGuard` reads `Authorization: Bearer <token>`: a missing header or a scheme other than Bearer gives 401 `{ "error": "unauthorized" }` with `WWW-Authenticate: Bearer`; a bearer token whose SHA-256 digest matches none of the configured digests gives 403 `{ "error": "forbidden" }`; a match attaches the admin id to the request. Compare digests with `crypto.timingSafeEqual` over equal-length buffers and check every configured digest (no early return). Neither error body nor any log line contains the token, a digest or listing data. Every admin response sends `Cache-Control: no-store`.

Routes (all behind the guard): `GET /api/admin/review` returns `{ items: AdminQueueItem[] }` for pending listings oldest first (`created_at`, then `id`) and reads no image bytes, so 200 pending listings with images stay under 3 seconds; `GET /api/admin/listings/:id` returns `AdminListing` for a listing in any status (pending, approved or rejected), with every submitted field including `submitterPhone`, plus `status`, `rejectionReason` and `imageUrl` `/api/admin/listings/:id/image` when an image exists; `GET /api/admin/listings/:id/image` returns the stored bytes for a listing in any status with the sniffed `Content-Type` and `X-Content-Type-Options: nosniff`. Unknown or malformed ids are 404 `not_found`. Approving and rejecting are a separate change on the same controller file.

Dispatcher isolation: every test in this ticket's new test file that starts the app passes `dispatchIntervalMs: 0` (spec.md § Interfaces, `DirectoryOptions`) unless it tests delivery, which this ticket does not. Without it, a notification ticket built earlier would start a one second timer that flips the `pending` outbox rows these tests assert on to `sent` and reads the injected clock, which breaks the "stays pending" and clock-read-count assertions.

## Not in this ticket

- Approve and reject routes (they extend `admin.controller.ts` in the next admin ticket).
- The admin web page and its token field.
- Sessions, cookies, OTP, throttling of wrong tokens.

## Done when

- `server/test/admin-access.test.ts` (new) passes with tests named `admin routes answer 401 without a bearer header and 403 for an unlisted token with no listing data`, `admin routes deny everyone when BAATRA_ADMINS is unset`, `parseAdmins rejects malformed and duplicated entries naming the position and no digest` (called directly), `malformed BAATRA_ADMINS stops startup without printing secrets` (spawns `main.js` with `PORT=0`, a temporary `DIRECTORY_FILE` copy and a malformed `BAATRA_ADMINS` that contains a recognisable digest-like string, waits for the exit and asserts a nonzero exit code, no listening port and that stdout and stderr contain neither that string nor any token), `admin queue lists pending listings oldest first and omits other statuses`, `admin detail returns every submitted field and the image bytes`, `admin detail and image answer for approved and rejected listings too` and `admin queue with 200 pending listings with images answers in under 3 seconds`.
- A test asserts that the token and its digest appear in no response body and in no captured server output.
- Every app these tests start sets `dispatchIntervalMs: 0`, so the `notification_outbox` rows they read stay `pending` and the clock is read only as asserted.
- All existing tests still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/admin-access.test.js
exit 0
prints admin queue lists pending listings oldest first and omits other statuses
$ node -e "if(!require('node:fs').readFileSync('server/dist/server/test/admin-access.test.js','utf8').includes('dispatchIntervalMs: 0'))process.exit(1);console.log('dispatcher timer off in tests')"
exit 0
prints dispatcher timer off in tests
```

## Reference

- spec.md § Decisions (Admin identity), § Interfaces (HTTP table, `AdminQueueItem`, `AdminListing`), § Edge cases
- `crypto.timingSafeEqual` throws `ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH` for unequal lengths, so compare SHA-256 digests (checked on Node 24.24.0)
- `map.md` Decisions, Nest facts: an error thrown while providers are built ends the process with exit code 1 instead of rejecting `NestFactory.create`; `server/test/directory-search.test.ts` (read-only: how a test spawns `main.js`)
- `server/src/moderation/registry.ts` (new in this feature, from an earlier ticket) and `core.module.ts` (the store, `StoredListing` and the `DIRECTORY_OPTIONS` token; see the Registry contract in spec.md)

## Answer

**Built**: `server/src/moderation/admin.config.ts` (`parseAdmins`, `ADMINS` token), `admin.guard.ts`, `admin.controller.ts`, `admin.module.ts` (factory provider on `'DIRECTORY_OPTIONS'`, guard, controller), `server/test/admin-access.test.ts` (committed first, alone).

**Proof**: `npm run build` clean; `npx eslint shared server web tests` clean; `node --test server/dist/server/test/admin-access.test.js` printed `# pass 9`, `# fail 0` (all eight named tests plus the token-leak test); the dispatcher check printed `dispatcher timer off in tests`; `node plans/discovery/verify.mjs test` printed `Verified project test` (66 pass, 0 fail). The test-only commit failed all 9 tests by the `module exists` assertion. The 200-listing queue answered in about 70 ms.

**Decisions**: `AdminGuard` sets `Cache-Control: no-store` itself (and `WWW-Authenticate: Bearer` on 401), so every admin answer, including 403 and 404, is uncached without per-route headers. `Authorization` must be `Bearer <token>` with a non-empty token, else 401. Duplicate ids and duplicate digests are both "duplicate" errors naming the 1-based entry position. `cityName` comes from one `loadDirectory` call per request and falls back to the city id; a directory read failure answers 503 `directory_unavailable`.

**Shortcuts taken**: none.

**For later tickets**: ticket 08 adds approve and reject to `AdminController`; `request.adminId` holds the admin id after the guard, read it with `@Req()`. The guard already sets no-store for all admin routes.

Handoff: Admin gate, queue, detail and image routes are done and tested; ticket 08 extends admin.controller.ts using `request.adminId` set by AdminGuard.
