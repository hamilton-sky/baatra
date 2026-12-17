# Bootstrap the local runtime and public contract

Type: task
Status: open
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
