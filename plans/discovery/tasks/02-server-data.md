# Load validated synthetic snapshots and list cities

Type: task
Status: claimed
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
