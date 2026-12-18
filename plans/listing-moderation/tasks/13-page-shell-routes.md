# Serve the HTML shell for the new page paths

Type: task
Status: open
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
