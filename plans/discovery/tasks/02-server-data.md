# Load validated synthetic snapshots and list cities

Type: task
Status: submitted
Blocked by: 01
Test first: yes
Level: 3
Story: server
Builder: backend
Touches: server/data/directory.json, server/src/directory.data.ts, server/src/directory.controller.ts, server/src/app.module.ts, server/test/directory-data.test.ts

First commit only a test under server/test/ that launches the bootstrap server and asserts a 200 city-list response with the contracted shape. The existing server must start and answer; its 404 at this new route is a product assertion failure. After the test-only commit, create the fixture and central loader. Validate before publishing a snapshot and read fresh using the configured process-local path. GET /api/cities projects id/name only, owns the generic directory error response and disables caching. Test file updates on the running server and invalid topology or coordinates. Pin every fixture canary and Friday schedule from the spec. Include approved, pending and rejected records and matching canaries as specified. Test the published contract and prove raw data is unreachable by HTTP.

## Not in this ticket

- Search filter composition and hours computation are the second server slice.

## Done when

- `node plans/discovery/verify.mjs test:server` exits 0 and prints `Verified project test:server`.

```check
$ node plans/discovery/verify.mjs test:server
exit 0
prints Verified project test:server
```

## Reference

- spec.md and commands.md

## Answer

- **Built** — The checked-in synthetic fixture, fresh validated snapshot loader, and `GET /api/cities` in the bootstrap module. The HTTP test pins the full fixture, projects the city list, and checks privacy and reload on the running server.
- **Proof** — At test-only commit `1694ac8`, `node plans/discovery/verify.mjs test` exited 1 with the expected `404 !== 200` on the city request and two passing bootstrap tests. After implementation, `node plans/discovery/verify.mjs test:server` exited 0 with 1 passing test, zero skips, and `Verified project test:server`. The test checked four raw-file URLs, rejected seven invalid or missing snapshots with generic 503 responses, and recovered after valid replacement. `node plans/discovery/verify.mjs lint` exited 0 and printed `Verified project lint`. The full green Test command was left to the conductor's gate.
- **Decisions** — Resolve the default fixture relative to the compiled server module. Read and validate the entire snapshot per call before projecting any fields. Capture the environment override once at process startup and support explicit paths for the next server ticket's app seam.
- **Shortcuts taken** — none.
- **For later tickets** — Reuse `loadDirectory(path)` and `DirectoryDataError` from `directory.data.ts`. Optional Friday offsets are preserved in the loaded data. The hours computation applies the default of 60.

Handoff: The production city endpoint and server-only fixture are ready. Ticket 03 can reuse the loader and pass the explicit fixture path from the directory app seam.
