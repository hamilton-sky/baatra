---
type: gotcha
title: Checks refuse to run outside Node 24 or without full git history
description: Read when verify.mjs, the preflight or an acceptance run fails before testing anything.
files: plans/discovery/verify.mjs; .github/preflight.mjs; package.json; .github/workflows/ci.yml
sources: plans/discovery/verify.mjs; .github/preflight.mjs; plans/listing-moderation/delivered-in-run3/13-page-shell-routes.md; plans/listing-moderation/delivered-in-run3/15-acceptance.md; 80e0fef; Docs/discovery-verification.md
---
`plans/discovery/verify.mjs` (the Build/Test/Lint/Typecheck/Smoke commands of both
plans) stops with `Node 24 is required` on any other major version. Ticket 13 hit
this on a machine with only Node 26: its verify and discovery acceptance runs could
not happen there, and the acceptance printed empty passed and failed lists instead
of an error. Commit 80e0fef re-ran it on Node 24. Ticket 15 notes the default Node
on that machine was 26 and used `PATH=/opt/homebrew/opt/node@24/bin:$PATH`.
`package.json` `engines` also pins Node 24.x and npm 11.x.

Other things `verify.mjs` and `.github/preflight.mjs` need:
- Commit `da9c571` (the docs-only baseline) must be in history and an ancestor of
  HEAD (`git merge-base --is-ancestor`). A shallow clone fails; CI checks out with
  `fetch-depth: 0` for this reason.
- A marker `node_modules/.baatra-lock-sha256`. If it is missing or does not match
  the lockfile hash, verify runs `npm ci` first. `verify.mjs setup` forces that.
- Chromium installed through Playwright (`npx playwright install chromium`);
  browser checks are mandatory, not skipped.
- `node:sqlite` loads with no flag on Node 24 (release candidate module, Stability 1.2).

So when a check "fails" with no test output, check `node --version` and
`git log da9c571 -1` before touching code.

Time of day also matters for one manual probe: Docs/discovery-verification.md
runs a production Chromium probe against the real clock, which only works
Monday to Thursday 08:00-22:00 Israel time, when the fixture bakery is open.
Automated tests use a fixed clock instead.
