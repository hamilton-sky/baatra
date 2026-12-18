# Serve the HTML shell for the new page paths

Type: task
Status: resolved
Blocked by: —
Test first: yes
Level: 3
Builder: backend
Reviewer: api-compatibility
Touches: server/src/directory-app.ts, server/test/spa-shell.test.ts

The new pages (`/register`, `/admin/review`, `/listing/:id`) are client-rendered, so a direct visit or a reload must get `web/dist/index.html`. In `createDirectoryApp` in `server/src/directory-app.ts`, after the `useStaticAssets` call, answer `GET /register`, `/admin`, `/admin/...` and `/listing/<one segment>` with that file, as raw routes on `app.getHttpAdapter()` registered before `listen()` (Express 5 patterns `/register`, `/admin{/*splat}` and `/listing/:id`, see `map.md` Decisions, Nest facts). Every other path, every `/api/` path and every non-GET method keeps today's behavior, including the JSON 404 that `tests/bootstrap.test.mjs` pins and the `Cache-Control` and content type the static handler already sends for assets. `createDirectoryApp` keeps its signature.

## Not in this ticket

- The pages themselves and the client-side routing (web tickets).
- The registry, options and module wiring (the wiring ticket); this change does not read or need them.
- Any API route.

## Done when

- `server/test/spa-shell.test.ts` (new) passes with tests named `the shell is served for register, admin and listing paths` (GET returns 200, `text/html` and the same bytes as `/`) and `unknown api paths and other paths keep their JSON 404` (an unknown `/api/...` path, an unknown top-level path and `POST /register` are not the shell).
- All existing tests, including `tests/bootstrap.test.mjs`, and the nine existing acceptance criteria still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/spa-shell.test.js
exit 0
prints the shell is served for register, admin and listing paths
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- spec.md § Decisions (Routing without a router), § Edge cases
- `server/src/directory-app.ts`, `tests/bootstrap.test.mjs` (read-only: the pinned JSON 404 and the static asset checks)
- `map.md` Decisions, Nest facts: a raw adapter route added before `listen()` comes before Nest's controller routes and after `useStaticAssets` (checked locally; the Nest docs do not describe it)

## Answer

**Built**: `server/src/directory-app.ts` (three raw GET routes on the HTTP adapter after `useStaticAssets`, each `sendFile(webDist + 'index.html')`), `server/test/spa-shell.test.ts` (new, committed first).

**Proof**: `node --test server/dist/server/test/spa-shell.test.js`: pass 2, fail 0 (before the change: the shell test failed with `/register` 404 !== 200). `npm test` (build plus all node tests including `tests/bootstrap.test.mjs`): tests 81, pass 81, fail 0. `eslint` on both files: exit 0. `node plans/discovery/verify.mjs test` and `node plans/discovery/acceptance/run.mjs` could NOT be run here: this machine has Node 26 only and verify.mjs prints "Node 24 is required" (acceptance printed empty passed and failed lists). Left to the conductor on Node 24.

**Decisions**: `sendFile` with the absolute `webDist` path, so Express sets the same html content type and caching headers as the static handler. No catch-all; `/listing/:id` matches one segment only, so `/listing/a/b` keeps the JSON 404. The negative test passes before the change by nature (those paths were already 404).

**Shortcuts taken**: none.

**For later tickets**: ticket 16 also edits `directory-app.ts`; keep the shell routes after `useStaticAssets`.

Handoff: shell routes for `/register`, `/admin{/*splat}` and `/listing/:id` are in `createDirectoryApp`; verify.mjs and the discovery acceptance still need a run on Node 24.

## Review findings (round 1, pair review)

QUALITY
1. minor server/src/directory-app.ts: `sendFile` is called with no error callback and no `index.html` check. If `web/dist/index.html` is missing, for example on an unbuilt web package, the shell paths fail through Express's default error path instead of the JSON 404. Static assets already depend on `web/dist`, so this is not a regression. Optionally pass a callback that calls `next()` on error. (no rule)
2. minor server/src/directory-app.ts: the hand-written `response: { sendFile(path: string): void }` type is looser than the real Express types, and `_request: unknown` ignores them. It is harmless because the adapter's `get` accepts any handler, and `NestExpressApplication` could supply the real types. (no rule)
3. minor server/test/spa-shell.test.ts: `HEAD` and a trailing-slash path such as `/register/` are not covered. Express answers both with the shell, which is acceptable. Optionally pin it. (no rule)

Hostile-caller probes, none of which found a way through:
- **Request path and pattern:**
  - `/register`, `/admin/...` and `/listing/:id` all send one fixed path (`webDist + 'index.html'`), so no part of the request reaches the filesystem. Traversal and `%2f` tricks cannot reach another file.
  - `/listing/a/b` and `/listing` are covered by the 404 test.
  - `/api/admin/...` is not matched, because the patterns are anchored at the root and the admin controller lives under `/api`.
- **HTTP method:** the routes are GET-only, and `POST /register` is tested to return the JSON 404.
- **Authentication:** the shell routes sit outside the admin guard. They serve only the public HTML shell and no data, so no check is skipped.
- **Compatibility:** the `createDirectoryApp` signature is unchanged. The static handler still comes first, so asset `Cache-Control` and content type are unchanged. Registering before `listen()` puts the raw routes ahead of Nest's controllers, but none of the controller routes (which are under `/api`) overlap with them.

Scope and tests:
- The diff touches only the ticket's two files plus the one `map.md` decision line. No shared or protected files changed.
- The tests use the same pattern as the existing `admin-access.test.ts` and can fail: they compare the shell bytes with `/` and check the content type, and the 404 test checks status, JSON type and not-the-shell.

I did not read the ticket's `## Answer`. I ran no codeintel queries, and no files were left behind. The ticket's last commit is `7bc965bbf213` and `HEAD` is the same commit, so no later commits were excluded.

ENGINEERING: {"action":"inform","summary":"Reviewed ticket 13 diff 6d1462d..7bc965b; no blocker or major found","reason":"Raw GET shell routes serve one fixed file and leave /api and non-GET untouched"}

STATUS: done
EVIDENCE: `git diff 6d1462d..7bc965b` over 4 files, with the ticket folder held back in the content diff. I did not run the build or tests myself: the conductor's notes say the full gate passed at 7bc965bbf213 and that the acceptance run failed. The acceptance failure is outside this quality pass, which does not judge Done when.
REVIEW: PASS

SPEC
- Done when 1 (`server/test/spa-shell.test.ts` passes with the two named tests): MET. I ran `node --test server/dist/server/test/spa-shell.test.js`. It exited with 2 tests, 2 pass and 0 fail. Both named tests passed: `the shell is served for register, admin and listing paths` and `unknown api paths and other paths keep their JSON 404`. They cover `/register`, `/admin`, `/admin/review` and `/listing/abc-123`, plus the `/api/...`, unknown, `/listing/a/b`, `/listing` and `POST /register` cases.
- Done when 2 (all existing tests, including `tests/bootstrap.test.mjs`, and the nine existing acceptance criteria still pass): NOT MET. The conductor reported a pass at 7bc965b, but its notes say the local inputs could not be fingerprinted and to recheck. I tried.
  - `node plans/discovery/verify.mjs test` printed `Node 24 is required`. This host has Node 26, and the pipe I used hid the exit code.
  - `node plans/discovery/acceptance/run.mjs` printed `FLOW-VERIFICATION {"status":"error","failure_type":"harness","executed":0,...,"skipped":9,"errors":1}` and `FLOW-ACCEPTANCE {"passed":[],"failed":[]}`. That is a harness error, so it does not show `"failed":[]` as a pass.
  - `node plans/listing-moderation/acceptance/run.mjs` ran under Node 26. Its build failed, and it reported 3 passed and 12 failed. I saw no failure about shell routes, and the failing tests belong to tickets that are not built yet. Reading the code, I saw no way for this change to break `bootstrap.test.mjs`. It adds only GET routes on three explicit patterns, so `/api/*` and non-GET requests are untouched.
  - The conductor did not explicitly defer this check, so I cannot mark it DEFERRED. Rerun the bullet under Node 24.
- ticket's own `check` block: the first command (`verify.mjs test`) is the same one as in bullet 2, so it is also unverified here. The second command (`spa-shell.test.js`) matches bullet 1. The third (`plans/discovery/acceptance/run.mjs`) failed with a harness error, as noted above.
- scope: OK. The range `6d1462d..7bc965b` changes the `Touches` files `server/src/directory-app.ts` (+5) and `server/test/spa-shell.test.ts` (new). It also changes `plans/listing-moderation/map.md` (one decision line) and the ticket file itself. The `map.md` decision line is the normal per-ticket map entry. No Shared files changed, and the signature of `createDirectoryApp` is unchanged. The ticket's `Status` went from `open` to `resolved`. No later commits touch this ticket, so `END` is `HEAD`.
- test first: OK. Commit 5636078 added the failing test, and the conductor saw it fail. The test would fail without the production change, because `/register` would otherwise return the JSON 404 and the shell comparison would break.

Compatibility notes (api-compatibility focus), none blocking:
- `http.get` also answers HEAD, as Express does. This is harmless.
- The JSON 404 for unknown paths is preserved. This is asserted for `/api/nothing-here`, `/api/admin/nothing`, `/nothing-here`, `/listing/a/b`, `/listing` and `POST /register`.
- Raw routes are registered before `listen()`, as the ticket's Nest facts require.

ENGINEERING: {"action":"inform","summary":"Done when bullet 2 could not be rechecked here: the host has Node 26 and verify.mjs needs Node 24, and plans/discovery/acceptance/run.mjs reports a harness error.","reason":"The conductor's pass at 7bc965b has unfingerprinted local inputs, so it cannot count as MET (conductor). A rerun under Node 24 should settle it."}

codeintel: none run

STATUS: fail
EVIDENCE: `node --test server/dist/server/test/spa-shell.test.js` gave 2 pass, 0 fail. `node plans/discovery/verify.mjs test` printed "Node 24 is required". `node plans/discovery/acceptance/run.mjs` printed a harness error with `"failed":[]` and 9 skipped. Done when bullet 2 is therefore unverified and I marked it NOT MET.
REVIEW: FAIL

## Answer (round 2)

**Review fixes**: the only blocking finding was that Done when bullet 2 could not be rechecked on Node 26. No code change was needed. Re-ran on Node 24.24.0: `node plans/discovery/verify.mjs test` printed "Verified project test" (tests 81, pass 81, fail 0); `node --test server/dist/server/test/spa-shell.test.js` pass 2, fail 0; `node plans/discovery/acceptance/run.mjs` printed `"passed":[9 criteria],"failed":[]` (executed 9, passed 9). The three minor quality findings (sendFile error callback, looser response type, HEAD and trailing slash not pinned) are optional and left alone to stay in scope.

Handoff: shell routes are in place and verified on Node 24; nothing further for later tickets.
