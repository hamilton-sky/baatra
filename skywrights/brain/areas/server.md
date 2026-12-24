---
type: area
title: Server (NestJS app and its wiring)
description: Read before you add a route, a module or an app option on the server.
files: server/src/directory-app.ts; server/src/app.module.ts; server/src/moderation/core.module.ts; server/src/main.ts; server/src/directory.service.ts
sources: plans/listing-moderation/spec.md; plans/listing-moderation/delivered-in-run3/12-server-wiring.md; plans/listing-moderation/delivered-in-run3/13-page-shell-routes.md; plans/listing-moderation/delivered-in-run3/16-admin-hardening.md; plans/discovery/spec.md
---
One Nest app serves the API and the built web page on one loopback origin.

Two entry points, on purpose:
- `main.ts` is the production launcher. It fills options from `DIRECTORY_DB_FILE`,
  `BAATRA_ADMINS` and `PORT` (`DIRECTORY_FILE` is read in `directory.data.ts`)
  and listens on 127.0.0.1.
- `createDirectoryApp(options)` in `directory-app.ts` is the seam every test uses.
  It returns a configured app that is not listening yet; tests bind port 0 and close it.
  Clock (`now`), sunset (`sunset`), outage (`notifyOutage`) and dispatcher timer
  (`dispatchIntervalMs`, 0 = off) are options here only. The discovery spec forbids a
  production clock switch, a query parameter or an env var that changes time.
  New options are added as optional fields so old callers keep compiling.

Module layout (ticket 12):
- `CoreModule.forRoot(options)` is `@Global()` and exports the token
  `'DIRECTORY_OPTIONS'`, `Registry` and `DirectoryService`. Inject them anywhere
  without importing CoreModule. A provider left out of `exports` fails with
  `UnknownDependenciesException` (probe in map.md).
- `AppModule.configure` imports CoreModule plus the feature shells
  `RegistrationModule`, `PublicListingsModule`, `AdminModule`, `NotificationsModule`.
  The point was that later work fills a shell and does not edit `app.module.ts` or `main.ts`.

Request order inside `createDirectoryApp` matters (ticket 16, ticket 13):
1. Nest's body parser is turned off at create, an `/api/admin` middleware authenticates
   non-GET requests, then the JSON and urlencoded parsers are added back.
2. `useStaticAssets(web/dist)`.
3. Raw adapter GET routes `/register`, `/admin{/*splat}`, `/listing/:id` send
   `web/dist/index.html`. They run ahead of Nest controllers. `/api/...` unknowns keep
   the JSON 404 that `tests/bootstrap.test.mjs` pins.
A new client-rendered page path needs a shell pattern added here.

API conventions (both specs): JSON bodies, errors as `{error: "<code>"}`,
`Cache-Control: no-store` on directory and admin APIs, 400 for bad input,
503 `directory_unavailable` when `directory.json` cannot be read.

Most of `server/src` is Protected in `skywrights/commands.md`: change it only when an
approved plan names the file. See [stored data](database.md), [Nest pitfalls](../gotchas/nest-pitfalls.md).
