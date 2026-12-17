# Bootstrap the local runtime and public contract

Type: task
Status: resolved
Blocked by: —
Test first: no
Level: 3
Floor: allow config
Touches: package.json, package-lock.json, .gitignore, eslint.config.mjs, tsconfig.json, shared/discovery.ts, server/tsconfig.json, server/src/main.ts, server/src/app.module.ts, web/index.html, web/vite.config.ts, web/src/main.tsx, web/src/styles.css, tests/bootstrap.test.mjs

Implement the locked npm scripts declared in commands.md and verify.mjs. This is the initial tooling configuration and contract only. Start from Node 24/npm 11. Use one npm package in ESM mode. Allowed runtime dependencies are React, React DOM, NestJS common/core/platform-express, reflect-metadata, rxjs, and @hebcal/core. Allowed development dependencies are TypeScript, Vite, the React and Tailwind Vite plugins, Tailwind, ESLint and its TypeScript integration, Playwright 1.63.0 and required first-party types. Use NodeNext for Nest and emit decorator metadata with tsc. Compile Nest and its TypeScript test files before running Node’s built-in test runner, use ESM .js specifiers for relative imports, and leave Vite to handle browser bundling. Run browser .mjs tests with node --test and Playwright Chromium. Do not use a second test runner or unpinned package fetches in checks. Use compatible module settings for the locked packages and verify the exact library API. Use the existing installed Chromium or provision the pinned browser before acceptance. Build both parts and have Nest serve web/dist on loopback, keeping /api outside SPA handling. Bind PORT=0 for isolated tests. Create typed shared API contract, base Hebrew HTML and Tailwind. Add a real boot test for the built same-origin shell, including root HTML and asset response. Scope project Test to the bootstrap and lane tests. Discover lane tests by actual test-file presence without checking for the implementation modules or feature readiness. Set server tsconfig rootDir to repository root and output to server/dist so source main emits as server/dist/server/src/main.js. Compile future server/test/**/*.test.ts from the first tsconfig and run compiled tests with node --test. Server tests may use the existing loopback bootstrap entry, and web tests may use the existing built shell with a fresh loopback port before either lane writes its app code. Test:server and test:web must run the matching tests once they exist. Before they exist, run a relevant bootstrap smoke in that target and identify it as bootstrap coverage. Build before boot tests, and use the real built-app boot test plus typecheck for Smoke. The plan wrapper automatically installs at the first scaffold command in each checkout, including integration immediately after bootstrap merge. Explicit Setup in a scaffold checkout always installs cleanly. Keep node_modules and the install marker ignored. Document exact package decisions in Answer. The narrow config floor permission is required to create the first lint/test configuration. Apply all commands from the first scaffold transition onward.

## Not in this ticket

- Directory behavior and resident controls belong to the two stories.

## Done when

- `node plans/discovery/verify.mjs smoke` exits 0 and prints `Verified project smoke`.

```check
$ node plans/discovery/verify.mjs smoke
exit 0
prints Verified project smoke
```

## Reference

- spec.md and commands.md

## Answer

- **Built**: One locked ESM package, project scripts, independent Nest/Vite TypeScript settings, ESLint, a shared discovery contract, the Hebrew RTL shell, loopback Nest static serving, and built-app HTTP and Chromium tests.
- **Proof**: `node plans/discovery/verify.mjs smoke` exited 0 and printed `Verified project smoke` after successful typecheck, build, and two boot tests with zero skips. The server test checked HTML and its JavaScript asset plus a JSON API 404. Chromium checked RTL rendering and same-origin requests. Lint and both targeted test wrappers exited 0. The targets each reported one passing bootstrap test. The full Test command was left to the conductor's gate.
- **Decisions**: Node 24.24.0 and npm 11.21.3 generated the lock. Direct runtime pins are Nest common/core/platform-express 11.2.14, React and React DOM 19.3.1, reflect-metadata 0.2.2, rxjs 7.8.2, and @hebcal/core 6.17.1. Direct dev pins are TypeScript 5.9.3, Vite 8.4.4, React Vite plugin 6.3.1, Tailwind and its Vite plugin 4.3.5, ESLint 10.17.0, typescript-eslint 8.76.0, Playwright 1.63.0, and Node/React/React DOM types 24.19.5/19.3.4/19.3.0. Existing Playwright Chromium launched successfully. npm reported the optional fsevents install-script notice during clean install, and install and smoke completed successfully.
- **Shortcuts taken**: none.
- **Review fixes**: The build clears generated `server/dist` before tsc, so both server test runners discover only current outputs. With two temporary TypeScript tests, deleting one source previously still ran both tests. The fixed `test:server` ran two tests before deletion and only the remaining test after deletion. The obsolete JS output was absent. Removing the final source restored server bootstrap coverage. Fresh smoke passed both built-app tests with zero skips and printed `Verified project smoke`. Lint and the web target passed.
- **For later tickets**: The server entry is `server/dist/server/src/main.js`; `PORT=0 npm start` announces its loopback URL as a standalone line. The server and browser test patterns are `server/test/**/*.test.ts` and `web/test/**/*.test.mjs`. The locked Hebcal API accepts `new GeoLocation(name, latitude, longitude, 0, 'Asia/Jerusalem')` and `new Zmanim(location, date).sunset()`. With June 12, 2026 at noon UTC and the Bnei Brak coordinates, this returned `2026-06-12T16:47:20.000Z`.

Handoff: The locked runtime and bootstrap tests are ready. Both lanes can add tests under their respective test paths and share the public types in `shared/discovery.ts`. Each build refreshes the generated server output before compiling the current test sources.

## Review findings (round 1, single review)

SPEC
- `node plans/discovery/verify.mjs smoke`: MET - exited 0, passed both built-app bootstrap tests, and printed `Verified project smoke`.
- scope: OK
- test first: n/a

QUALITY
1. major package.json: `test` and `test:server` discover compiled tests in `server/dist`, which `tsc` leaves in place after source deletion. To reproduce in a writable checkout, run the lane with two server tests, delete or rename one source test, and rerun. The obsolete compiled test still runs as long as one source test remains. If all sources are removed, `test:server` falls back to bootstrap while `test` still runs the obsolete tests. Clean the server output before compilation or select compiled tests from the current source test list. (no rule)

Boundary probes covered `PORT=0`, HTTP methods and paths, query input at `/api/search`, missing assets, and the server data path. The listener bound loopback, GET and HEAD `/` served HTML, and the other probes returned JSON 404s. The locked `@hebcal/core` ESM exports produced a sunset timestamp. The shared contract has no runtime parser in this ticket.

ENGINEERING: {"action":"inform","summary":"The current bootstrap checks pass, but server test discovery can run obsolete compiled tests.","reason":"The build retains old test outputs and the project runner globs the output directory."}
STATUS: fail
EVIDENCE: `node plans/discovery/verify.mjs smoke` exited 0. Script inspection found that both server test runners glob retained build output. The conductor’s city-selection failure exercises later story behavior.
REVIEW: FAIL
