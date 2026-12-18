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
