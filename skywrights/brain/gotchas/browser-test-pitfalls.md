---
type: gotcha
title: Browser tests that hang, race or match the wrong element
description: Read before you add or change a Playwright test, or when a browser test hangs or is flaky.
files: web/src/register/register-api.ts; web/test/register-body.test.mjs; web/test/filters.test.mjs; web/test/results.test.mjs; web/test/admin.test.mjs; plans/listing-moderation/acceptance/story_1_register_a_listing.test.mjs
sources: plans/listing-moderation/tasks/17-register-drain-body.md; 3ca254b; 9bfe5f1; plans/listing-moderation/learnings.md; plans/listing-moderation/spec.md; plans/discovery/map.md; plans/listing-moderation/followups.md
---
1. A `no-store` response the page never reads hangs the test (ticket 17, 3ca254b).
   The API sends `Cache-Control: no-store`. The register page returned on a 201
   without reading the body, and Chromium then never completed that body, so the
   acceptance test's `response.json()` waited forever, while the page itself showed
   success. It took a whole extra ticket after all others passed. Rule now in
   `register-api.ts`: read every response body, even when the status says enough.
   Do the same in new web API helpers.
2. Native `<select>`: choose with `locator.selectOption(value)`, not focus plus
   ArrowDown and Enter (9bfe5f1, "select native city option reliably").
3. Vite cache: every web test file passes its own `cacheDir` made with
   `mkdtemp('node_modules/.vite-<name>-')` and removes it after. A shared cache raced
   on cold full suites (spec Risks; learnings 09).
4. Strict locators: the public detail acceptance finds today's hours by
   `bdi[dir="ltr"]` and their text. Do not reuse that markup elsewhere on the page
   (the weekly schedule table uses plain cells) or the locator matches twice
   (learnings 10).
5. Tests find elements by Hebrew accessible names and messages listed in the
   listing-moderation spec. Changing a label changes the tests' contract.
6. Mocks: web tests mock `/api/...` with `page.route` (admin: `**/api/admin/**`,
   learnings 11) and run against the Vite dev server, which already falls back to
   `index.html` for page paths. Acceptance tests use the real built server.
7. `node --test` hides pass counts behind `verify.mjs test`; use
   `node --test --test-reporter=tap <file>` to see `# pass` (learnings 09).
8. Timer-based tests are slow and can flake under load: the notification timer test
   waits on real 25 ms and 150 ms timeouts (followups 05). Prefer an injected clock
   and calling `runDue()` directly (learnings 05).
9. Editing CSS with `sed -i` differs on macOS (`-i ''`); learnings 11 suggests a
   script or the Edit tool.
