# Wire the registry and options into the Nest app

Type: task
Status: resolved
Blocked by: 03
Test first: yes
Level: 3
Builder: backend
Reviewer: api-compatibility
Touches: server/src/directory.service.ts, server/src/moderation/core.module.ts, server/src/moderation/registration.module.ts, server/src/moderation/admin.module.ts, server/src/notifications/notifications.module.ts, server/src/listings/listings.module.ts, server/src/app.module.ts, server/src/main.ts, server/test/core-wiring.test.ts

Plug the finished `Registry` into the app and give every later server ticket its own empty module file, so none of them edits `app.module.ts`, `main.ts` or the options.

Extend `DirectoryOptions` in `server/src/directory.service.ts` with the optional fields `dbFile`, `admins`, `notifyOutage` and `dispatchIntervalMs` from `spec.md` § Interfaces, and give `DirectoryService` a second constructor argument for the registry (stored, not used yet). Add a `@Global()` `CoreModule` (`core.module.ts`, new) providing the string token `'DIRECTORY_OPTIONS'` (the options), the `Registry` (opened from `options.dbFile ?? ':memory:'`, closed on module destroy; log one `console.warn` when it is in memory) and `DirectoryService`, exported with those names as the Registry contract in `spec.md` says. Add empty module shells `RegistrationModule` (`registration.module.ts`), `AdminModule` (`admin.module.ts`), `NotificationsModule` (`notifications.module.ts`) and `PublicListingsModule` (`listings.module.ts`), which `AppModule.configure` imports along with `CoreModule`. `main.ts` passes `dbFile` from `DIRECTORY_DB_FILE` and `admins` from `BAATRA_ADMINS`. `DirectoryController` stays in `AppModule`. A search request must not read the injected clock more than once, as today. Tests in this ticket that create registry rows start the app with `dispatchIntervalMs: 0`, so a dispatcher built by a later ticket cannot deliver those rows or read the clock under them.

## Not in this ticket

- The store itself (`registry.ts`, migrations): already built, only imported here.
- Page shell routes in `directory-app.ts` (their own server ticket).
- Registration, admin, public detail and notification logic: they only fill the empty shells created here.
- The `NotificationChannel` interface and the dispatcher.
- `enableShutdownHooks()` or signal handling: a spawned server stopped by a signal is not closed, and its rows survive because every registry write is a committed transaction (`map.md` Decisions, Nest facts).

## Done when

- `server/test/core-wiring.test.ts` (new) passes with tests named `server starts in memory without DIRECTORY_DB_FILE and writes no database file` (it spawns `server/dist/server/src/main.js` with `PORT=0`, no database setting and a temporary `DIRECTORY_FILE` copy, and shows a stderr warning, a 200 from `/api/cities` and no `.sqlite` file next to either data file), `createDirectoryApp opens the file named by dbFile and reopens it with the same rows` and `search reads the injected clock once per request with the registry wired in`.
- The existing server tests, `tests/bootstrap.test.mjs` and the nine existing acceptance criteria stay green.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/core-wiring.test.js
exit 0
prints server starts in memory without DIRECTORY_DB_FILE and writes no database file
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- spec.md § Design, § Decisions (Default storage, Server wiring refactor), § Interfaces (`DirectoryOptions`, Registry contract)
- `server/src/app.module.ts`, `server/src/directory.service.ts`, `server/src/main.ts`, `server/test/israel-hours.test.ts` (read-only: how the clock-read count is asserted)
- `server/src/moderation/registry.ts` (new in this feature, from the store ticket this one is blocked by)
- docs: https://docs.nestjs.com/modules#global-modules (exported providers of a `@Global()` module need no import) and https://docs.nestjs.com/fundamentals/lifecycle-events (`app.close()` runs `onModuleDestroy`); `map.md` Decisions, Nest facts, for the local probe (`listen()` alone runs init hooks)

## Answer

Built: `DirectoryOptions` gained `dbFile`, `admins`, `notifyOutage`, `dispatchIntervalMs`; `DirectoryService` takes the `Registry` as second argument (stored, unused). New `CoreModule` (`@Global()`, `CoreModule.forRoot(options)` dynamic module) provides and exports `'DIRECTORY_OPTIONS'`, `Registry` (opened from `dbFile ?? ':memory:'`, one `console.warn` when in memory, closed in the module's `onModuleDestroy`) and `DirectoryService`. Empty shells `RegistrationModule`, `AdminModule`, `NotificationsModule`, `PublicListingsModule`; `AppModule.configure` imports them and `CoreModule.forRoot`. `main.ts` passes `DIRECTORY_DB_FILE` and `BAATRA_ADMINS`. Test `server/test/core-wiring.test.ts` (test-only commit first).

Proof: `node --test server/dist/server/test/core-wiring.test.js` pass 3, fail 0. `node plans/discovery/verify.mjs test` printed `Verified project test` (exit 0). `node plans/discovery/acceptance/run.mjs` printed `"failed":[]` with nine passed. eslint on server clean, `npm run build` clean.

Decisions: `CoreModule.forRoot(options)` because the options are only known in `configure`; the registry is closed by `CoreModule.onModuleDestroy` since `registry.ts` is not editable here.

Shortcuts taken: none.

Retry fix: removed two stray tracked files whose names contained a space (`server/src/listings/listings.module.ts PublicListingsModule`, `server/src/notifications/notifications.module.ts NotificationsModule`); the real module files are unchanged. Re-proved: core-wiring test pass 3 fail 0, verify test printed `Verified project test`, acceptance `"failed":[]`.

For later tickets: inject `'DIRECTORY_OPTIONS'`, `Registry` and `DirectoryService` anywhere without importing `CoreModule`. The DirectoryService registry field is `private readonly registry`; ticket 06 starts using it.

Handoff: wiring is done and the four shells are empty and imported by `AppModule`; later tickets fill the shells and never touch `app.module.ts`, `main.ts` or the options.
