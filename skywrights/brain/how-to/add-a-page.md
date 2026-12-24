---
type: how-to
title: Add a client-rendered page
description: Read before you add a new screen at its own URL.
files: web/src/routes.ts; web/src/main.tsx; server/src/directory-app.ts; server/test/spa-shell.test.ts; web/test/register.test.mjs
sources: plans/listing-moderation/spec.md; plans/listing-moderation/map.md; plans/listing-moderation/delivered-in-run3/13-page-shell-routes.md; plans/listing-moderation/learnings.md
---
This is how the three moderation pages (`/register`, `/listing/:id`,
`/admin/review`) were added (tickets 09, 10, 11, 13).

1. Page file: `web/src/pages/<Name>.tsx`, default export a component taking
   `{ id?: string }`. It is picked up by `import.meta.glob('./pages/*.tsx')` in
   `main.tsx` and gets its own chunk.
2. Route: add the path to `routeFor` in `web/src/routes.ts` and the page name to
   the `Route` type.
3. API helper: put fetch code in its own `web/src/<area>/<area>-api.ts` like
   `register-api.ts`. Validate the response shape and read every body
   (see [browser test pitfalls](../gotchas/browser-test-pitfalls.md)).
4. Server shell: a direct visit or reload must get `web/dist/index.html`. Add the
   Express 5 pattern to the list in `createDirectoryApp` (`directory-app.ts`, a
   Protected file, so the plan must name it). Pattern syntax that works:
   `/listing/:id` matches one segment; `/admin{/*splat}` matches `/admin` and below;
   `/admin/*splat` does not match `/admin`. Extend `server/test/spa-shell.test.ts`,
   which also pins that `POST` and unknown `/api/...` paths are not the shell.
5. Styles: new classes with a page prefix like `lm-`, logical properties only,
   44px targets, 16px base, no overflow at 320px.
6. Test: copy the harness of `web/test/register.test.mjs` (Vite dev server, own
   cacheDir, Chromium, `page.route` mocks). The dev server already serves the shell
   for any path, so the web test does not need the server ticket.
7. Hebrew strings: write them in the plan; tests use them as accessible names.

Search result cards do not link to detail pages and their markup is pinned; adding
a link is a separate decision (open question in listing-moderation map.md).
