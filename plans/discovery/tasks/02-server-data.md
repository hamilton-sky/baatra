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

- **Review fixes** — Decode snapshot bytes as strict UTF-8 before parsing JSON. Decode failures take the same DirectoryDataError path as read and parse failures. Each endpoint returned HTTP 200 for malformed bytes at test-only commit `397b756`, with 5 passes and 2 failures. After the fix, `node plans/discovery/verify.mjs test:server` exited 0 with 7 passes, zero skips and `Verified project test:server`. Both endpoints returned the generic 503 body with `Cache-Control: no-store`. Lint passed. The full green Test command is left to the conductor's gate.
- **Test-first send-back** — Replayed the exact historical `node plans/discovery/verify.mjs test` under Node 24.24.0 in detached checkouts with independent lockfile installs. At `1694ac8`, the city route returned 404 instead of 200 and both bootstrap tests passed (2 pass, 1 fail, exit 1). At `397b756`, both routes returned 200 instead of 503. The first, cold full run also reported a Vite dependency-cache rename error (`ENOTEMPTY`) and a browser timeout (10 pass, 3 fail, exit 1). On the same checkout with the cache populated, the exact full command exited 1 with 11 pass, 2 fail and zero skips. Both failures were the intended HTTP assertions. The historical `test:server` target reproduced just those two failures (5 pass, 2 fail, zero skips, exit 1). On the retry branch the same server target exited 0 with 7 pass, zero skips and `Verified project test:server`. Lint also exited 0 and printed `Verified project lint`. The cold Vite race belongs to the web lane.
- **Retry decision** — Keep the UTF-8 BOM visible to JSON.parse so snapshots with a BOM retain their previous rejection behavior.
- **For ticket 03** — The checkpoint's Unicode search finding belongs to ticket 03. Contextual lowercasing omits an approved listing named `ΟΣ` for the query `Σ` or `οσ`. Add a search regression and match normalized queries and searchable fields with Unicode case folding or equivalent matching.

Handoff: The shared loader now rejects malformed UTF-8 for cities and search. Ticket 03 still needs the independent Unicode substring fix.

## Review findings (round 2, checkpoint, story review of server)

FEATURE
- tickets met: 02, 03 (Done when checks assigned to the other reviewer)
1. blocker server/src/directory.data.ts:113 (ticket 02): Invalid UTF-8 inside a JSON string is silently replaced with U+FFFD and the loader publishes the damaged snapshot. Decode UTF-8 strictly and verify that both APIs return the generic 503 for this input. (no rule)
2. blocker server/src/directory.service.ts:17 (ticket 03): Searching for `Σ` omits an approved listing named `ΟΣ` because contextual lowercasing produces `σ` for the query and final `ς` for the name. Use Unicode case folding consistently on the query and searchable fields, and add a regression for this substring. (no rule)

ENGINEERING: {"action":"inform","summary":"Two server correctness bugs","reason":"Malformed snapshot bytes passed validation and a valid Unicode case-insensitive match was omitted"}
STATUS: fail
EVIDENCE: Node 24 probes against the compiled loader and loopback Nest API used fixtures streamed through /dev/stdin. The loader accepted a raw 0xFF byte as U+FFFD, and GET /api/search?city=test&q=%CE%A3 returned HTTP 200 with an empty results array. No files were written.
REVIEW: FAIL

FEATURE
- tickets met: 02, 03 for the Done when command
1. blocker server/src/directory.data.ts:113 (ticket 02): Invalid UTF-8 inside a JSON string is silently replaced with U+FFFD, allowing a malformed snapshot to pass validation. Decode UTF-8 strictly and return the existing generic 503 when decoding fails. (no rule)
2. blocker server/src/directory.service.ts:17 (ticket 03): Lowercasing fails Unicode case-insensitive substring matching. `ΟΣ` and `οσ` compare equal under Unicode case-insensitive matching, but the implementation misses the match because lowercasing produces `ος` and `οσ`. Apply Unicode case folding or equivalent matching after normalization and cover this case. (no rule)

ENGINEERING: {"action":"inform","summary":"Two server contract gaps remain","reason":"The focused tests pass but omit malformed UTF-8 snapshots and Greek sigma case equivalence."}
STATUS: fail
EVIDENCE: `node plans/discovery/verify.mjs test:server` at `1f76495` exited 0, passed 5 tests and printed `Verified project test:server`. It left ignored `server/dist` and `web/dist` build output. Node 24 probes confirmed silent UTF-8 replacement and the sigma mismatch.
REVIEW: FAIL

## Review findings (round 1, test first)

inconclusive test-first proof at 397b756eea (exit 1). Check the Test command, discovery and isolated dependencies. A missing runner or setup failure cannot prove a failing test.
