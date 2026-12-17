# Map: discovery

## Destination

A Hebrew RTL directory served locally on one origin. Residents pick a city, combine filters, switch results views and use a synthetic listing's call link.

**The bar.** Run the build, typecheck, lint and test commands in commands.md, then `node plans/discovery/acceptance/run.mjs`. Each exits 0. The acceptance command prints actual FLOW-VERIFICATION counts and FLOW-ACCEPTANCE with all nine IDs passed and an empty failed list. The last ticket records outputs and a separate Chromium observation.

## How to work this

- Use the approved commands and let the conductor assign and verify tickets.
- Keep work in the assigned lane. Setup verifies the exact docs-only base or installs cleanly from the lockfile in each lane. Any first project check after bootstrap, including the integration merge gate, installs automatically if node_modules has no marker for the current lockfile. Chromium is provisioned on this host and mandatory for browser checks and final acceptance.
- For a controlled interruption stop after a verified ticket and before claiming the next one in that story. Resume from that lane's verified commit and ticket Answer. Record the observed stop and restart in the run evidence.

## Decisions so far

- Dec 13 architecture from Docs/Technical Specification.md and Stories 1.1, 2.1 and 2.2 in Docs/bmad/epics.md at da9c571. Historical taskplane notes refer to the superseded benchmark. No app, lockfile, shared commands or separate Requirements file at the base.
- Research for the new dependency integration: Zmanim documents `GeoLocation`, a civil date and `sunset()`. Verify the export and signature against the exact locked package during bootstrap. docs: https://hebcal.github.io/api/core/classes/Zmanim.html
- Playwright supports a managed local web server and disabling reuse of an existing listener. The acceptance runner may instead launch its own isolated instance and verify readiness before assertions. docs: https://playwright.dev/docs/test-webserver

- 01 — Locked the ESM runtime, shared API types and same-origin loopback bootstrap with HTTP and Chromium smoke coverage.


- 02 — Validate each freshly read server snapshot before projecting the city list.
- 03 — Serve validated approved-only search and derive Friday closing from the Israel civil date.

- 02 — Reject malformed UTF-8 before JSON parsing so both directory endpoints fail closed.

## Open questions

None.

- 04 — Added the Hebrew city-first interface and relative search with validated session restore, persistent status and retry.

- 05 — Rendered local storefront cards in source-ordered masonry and a compact Hebrew table with a view toggle independent of filtering.

- 05 — Isolated the results browser test cache, removed excess selected-city hero height and kept the category heading intact at 320px.

- 03 — Match normalized names and neighborhoods with Unicode caseless search and literal punctuation.

- 03 — Fold normalized Unicode search text before literal matching, including multi-character case folds.

- 05 — Verified keyword retention and request-free Economic results for an unseen illustration, and added a singular Hebrew result announcement.

- 06 — Recorded the combined verification run and separate production Chromium interaction.

- 07 — Documented and checked the Israel-local opening window before the production Chromium probe starts.

- 08 — Restricted the production Chromium probe to Monday–Thursday, 08:00 inclusive to 22:00 exclusive in Asia/Jerusalem.
