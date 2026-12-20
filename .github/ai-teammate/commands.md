# Baatra project checks

Use a full Git checkout, Node 24, npm 11 and the locked Playwright Chromium.
Add feature-specific acceptance criteria and their executable in the reviewed plan.

Build: `node plans/discovery/verify.mjs build`
Test: `node plans/discovery/verify.mjs test`
Typecheck: `node plans/discovery/verify.mjs typecheck`
Lint: `node plans/discovery/verify.mjs lint`
Smoke: `node plans/discovery/verify.mjs smoke`
Setup: `node plans/discovery/verify.mjs setup`
Run: `npm start`
Check web/: `node plans/discovery/verify.mjs test:web`
Preflight: `node .github/preflight.mjs`
Test evidence: required
Shared: package.json, package-lock.json, tsconfig.json, eslint.config.mjs, shared/
Sensitive: server/src/moderation/, server/src/listings/, server/src/notifications/, shared/moderation.ts, web/src/admin/, web/src/pages/Admin.tsx, server/src/directory.service.ts, server/src/directory-app.ts, server/src/app.module.ts, server/src/main.ts
