# Commands and rules of this repo

Agents read this before they plan or build. `skywrights check` reads the lines that start with a name and a colon.

Test: npm test
Test workflow: ci.yml
Protected: server/src/moderation/, server/src/listings/, server/src/notifications/, server/src/directory.service.ts, server/src/directory-app.ts, server/src/app.module.ts, server/src/main.ts, shared/moderation.ts, web/src/admin/, web/src/pages/Admin.tsx, plans/
Reviewer: claude
Mode: report

- **Test** runs all tests from the top of the repo.
- **Test workflow** is the file in `.github/workflows/` that runs them on every pull request.
- **Protected** files change only when an approved plan names them.
- **Reviewer** is `claude` or `codex`, and a model after it if you like.
- **Mode** is `report`, which blocks nothing, or `block`.

## Before you start

- Use Node 24 and npm 11. Then run `node plans/discovery/verify.mjs setup` once.
- The browser tests need Chromium: `npx playwright install chromium`.

## Before you say it's finished

GitHub also runs these, so run them once here:

- `npm run typecheck` and `npm run lint`
- `node plans/listing-moderation/acceptance/run.mjs` runs the acceptance tests of discovery and moderation.

New plans go in `skywrights/plans/`. The `plans/` folder holds the approved plans and acceptance tests of earlier work.
