# Commands: discovery

Mode: feature
Build: node plans/discovery/verify.mjs build
Test: node plans/discovery/verify.mjs test
Typecheck: node plans/discovery/verify.mjs typecheck
Lint: node plans/discovery/verify.mjs lint
Smoke: node plans/discovery/verify.mjs smoke
Setup: node plans/discovery/verify.mjs setup
Run: npm start
Acceptance: node plans/discovery/acceptance/run.mjs
Acceptance criteria: local-runtime, city-first, filtered-search, visual-results, economic-results, israel-hours, city-data-reload, resilient-search, local-performance
Lanes: auto
Story server: strict
Story web: light
Shared: package.json, package-lock.json, tsconfig.json, eslint.config.mjs, shared/
