# What this repo knows

Read this first, then only the pages you need. How the brain works: `skywrights get brain`.
One line per page: the link, then when to read it. Pages go in these folders:

## Areas
<!-- - [Sign-in](areas/sign-in.md): before you change how people sign in. -->
- [Server (NestJS app and its wiring)](areas/server.md): before you add a route, a module or an app option on the server.
- [Web (React page, routing, styles)](areas/web.md): before you add a page, a screen state or styles in web/.
- [Shared contract (shared/)](areas/shared.md): before you change a type or validation rule used by both server and web.
- [Stored data (directory.json and the SQLite registry)](areas/database.md): before you change how listings, images or notifications are stored or read.
- [Tests and acceptance suites](areas/tests.md): before you add or change a test, or to know which check proves what.

## Decisions
- [React (Vite) + NestJS on one origin, browser never calls outside](decisions/stack-and-same-origin.md): before you add a dependency, an external service, or a browser fetch.
- [Local stand-ins for Supabase, admin login and WhatsApp](decisions/local-substitutes.md): before you touch admin sign-in, notifications or storage, or replace a stand-in.

## Gotchas (pitfalls of this repo)
- [Checks refuse to run outside Node 24 or without full git history](gotchas/node-24-and-verify.md): when verify.mjs, the preflight or an acceptance run fails before testing anything.
- [NestJS behaviours that broke or surprised this repo](gotchas/nest-pitfalls.md): when a Nest route, guard, module or startup error behaves unexpectedly.
- [Browser tests that hang, race or match the wrong element](gotchas/browser-test-pitfalls.md): before you add a Playwright test, or when one hangs or flakes.
- [The clock, Israel time and Erev Shabbat closing](gotchas/clock-and-israel-hours.md): before you touch hours, Open Now, sunset, timers or anything that reads the time.

## Terms
- [Business words and rules of Baatra](terms/business-words.md): when a product word or an FR/Story id in the task is unclear.

## How-to
- [Change the SQLite schema or what the registry stores](how-to/change-the-database-schema.md): before you add a table or column or change a stored format.
- [Add a client-rendered page](how-to/add-a-page.md): before you add a new screen at its own URL.
