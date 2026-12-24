---
type: gotcha
title: NestJS behaviours that broke or surprised this repo
description: Read when a Nest route, guard, module or startup error behaves unexpectedly.
files: server/src/directory-app.ts; server/src/moderation/admin.guard.ts; server/src/moderation/admin.controller.ts; server/src/moderation/registration.controller.ts; server/src/moderation/core.module.ts
sources: plans/listing-moderation/delivered-in-run3/16-admin-hardening.md; plans/listing-moderation/learnings.md; plans/listing-moderation/map.md; plans/listing-moderation/followups.md; f22ff6d; 4b86d00
---
Body parsing runs before guards (ticket 16, f22ff6d). An unauthenticated request with
malformed JSON to `/api/admin` got the body parser's 400, without `no-store`, instead
of 401/403. A Nest middleware does not help, because Nest registers its parsers before
module middleware. Fix in `directory-app.ts`: create the app with `bodyParser: false`,
`app.use('/api/admin', ...)` to authenticate, then `app.useBodyParser(...)`.
GET and HEAD skip the early check so an unknown GET under `/api/admin` stays a 404.

POST answers 201 by default. Add `@HttpCode(HttpStatus.OK)` where the spec says 200
(learnings 08). Registration keeps 201.

A provider that throws while Nest builds the app ends the process with exit code 1;
`NestFactory.create` does not reject (map.md, read in `@nestjs/core` exceptions-zone).
A test that expects a startup refusal (for example a malformed `BAATRA_ADMINS`) must
spawn `main.js` and check the exit code. An in-process `await createDirectoryApp()`
that expects a throw ends the test runner instead.

`listen()` runs `onModuleInit`; `close()` runs `onModuleDestroy` of dependants before
the registry's own hook, so the registry is still open while the dispatcher stops
(map.md). Shutdown hooks are not enabled, so on SIGTERM only committed rows survive.

Multer and uploads (map.md): multer has no default file size limit; Nest turns
`LIMIT_FILE_SIZE` into 413 and other limit codes into 400. A controller-scoped
`@UseFilters` catches what `FileInterceptor` throws. A non-multipart body skips multer
entirely, so the registration controller checks `req.is('multipart/form-data')` itself.

Guards attached to a controller only cover its declared routes; an unmatched
`/api/admin/...` path gets Nest's plain 404 (followups 07).

Default parameter values swallow an explicit `undefined`; test helpers pass `null`
for "no token" (learnings 08).

File names: ticket 12 had to be reopened (b616c37, 4b86d00) to delete two stray
tracked files whose names contained a space and a class name, such as
`listings.module.ts PublicListingsModule`. Check `git status` for odd names after a
generated edit.
