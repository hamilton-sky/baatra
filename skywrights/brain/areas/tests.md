---
type: area
title: Tests and acceptance suites
description: Read before you add or change a test, or when you need to know which check proves what.
files: package.json; tests/bootstrap.test.mjs; plans/discovery/verify.mjs; plans/discovery/acceptance/run.mjs; plans/listing-moderation/acceptance/run.mjs; .github/workflows/ci.yml; .github/check-results.mjs
sources: package.json; .github/workflows/ci.yml; .github/check-results.mjs; plans/listing-moderation/spec.md; plans/listing-moderation/learnings.md; plans/discovery/spec.md; skywrights/commands.md
---
Four layers, all on `node --test`. No Jest, no Playwright test runner.

1. Server tests, `server/test/*.test.ts`. They are compiled with the server into
   `server/dist/server/test/` and run from there, so `npm test` builds first.
   They import `createDirectoryApp` from the compiled path, listen on port 0 and
   use a fixed clock through `now`. Some paths are relative to the repo top
   (`resolve('server/data/directory.json')`), so run them from there.
   Apps in tests that do not test delivery pass `dispatchIntervalMs: 0`
   (spec, Notifications): a running dispatcher would turn pending outbox rows into
   sent ones and read the clock.
2. Web tests, `web/test/*.test.mjs`. Each starts its own Vite dev server on port 0
   (not the built app) and a real Chromium through `playwright`, and mocks the API
   with `page.route`. Each test file uses its own `node_modules/.vite-<name>-`
   cacheDir (learnings 09; a shared cache raced on cold full runs).
3. `tests/bootstrap.test.mjs`: the built server serves the HTML, an asset, and
   JSON 404 for unknown API paths; the page renders RTL in Chromium.
4. Acceptance suites under `plans/`, written outside the product code. Their output
   is one `FLOW-VERIFICATION` and one `FLOW-ACCEPTANCE` JSON line.
   `plans/listing-moderation/acceptance/run.mjs` first runs the discovery runner as a
   subprocess (it rebuilds `server/dist`), folds in its nine ids, then runs its own
   seventeen against the built app with a file database and a fixed clock.

What CI checks (ci.yml, check-results.mjs): Node 24, npm 11, the preflight,
`npm run smoke`, lint, `npm test`, then the listing-moderation runner.
`check-results.mjs` requires at least 100 tests, zero fail/skip/todo, and the passed
criteria to equal exactly the ids on the `Acceptance criteria:` and
`Acceptance existing:` lines of `plans/listing-moderation/commands.md`.
On pull requests it also runs `skywrights check --tests`.

Rules from the repo: keep every test as strict as found; `plans/` is Protected.
Lint covers test files too, so an unused variable in a test fails `npm run lint`
(learnings 04). Pitfalls: [browser tests](../gotchas/browser-test-pitfalls.md),
[Node version](../gotchas/node-24-and-verify.md), [clock](../gotchas/clock-and-israel-hours.md).
