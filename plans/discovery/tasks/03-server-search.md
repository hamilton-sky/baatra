# Serve approved search projections with Israel opening hours

Type: task
Status: submitted
Blocked by: 02
Test first: yes
Level: 3
Story: server
Builder: backend
Touches: server/src/directory-app.ts, server/src/main.ts, server/src/directory.controller.ts, server/src/directory.service.ts, server/src/israel-hours.ts, server/src/app.module.ts, server/test/directory-search.test.ts, server/test/israel-hours.test.ts

Use the loader as the one validation boundary and the contract in spec. Validate raw query structure, including malformed encoding and repeats, before filtering. Compare server-captured time in Asia/Jerusalem to weekday schedule and Friday sunset cap. Use the installed GeoLocation/Zmanim API and prove correct selection of the Israel civil date even across host timezones. Factor time computation once in the hours module. Expose the specified server-internal createDirectoryApp factory and test seams. First commit a test against the city-enabled server over HTTP which receives a valid HTTP response but fails the expected search status assertion. Add seam imports with the implementation after the red commit. Only a test injects clock or sunset failure. Test every pinned fixture case and Friday instant in the spec. Assert public allowlist fields, strict inputs, Boolean cases, approved-only results, Friday offsets, opening and closing boundaries, holiday-independent schedule, timezone and graceful failure. Record the results and anything a fresh builder would need in Answer.

## Not in this ticket

- Browser controls and rendering are a separate story.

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

- **Built** — The retry corrects raw query parsing in `directory.service.ts` and adds production HTTP coverage for both representations of the unknown key `?city`. Added `GET /api/search`, the directory service, the Nest test app factory, and Israel hours calculation. The production launcher and cities route use the same configured snapshot loader. Added production HTTP query tests in `directory-search.test.ts` and seam tests in `israel-hours.test.ts`.
- **Proof** — At test-only commit `72e7bdd`, `node plans/discovery/verify.mjs test` exited 1 with `404 !== 200` for search after the cities request returned HTTP 200. Three other tests passed. The test file is unchanged in the implementation commit. After implementation, `node plans/discovery/verify.mjs test:server` exited 0 with five passing tests, zero skips, and `Verified project test:server`. Coverage includes all fixture canaries, malformed and duplicate query inputs, public allowlists, both Friday dates and all three offsets, exact open and close edges, the earlier scheduled close, a holiday weekday, a closed weekend, a Pacific/Kiritimati process with differing UTC and Israel dates, invalid and throwing sunsets, and reloading and rejecting invalid snapshots. Lint and typecheck each exited 0 with their verification marker. Full green Test was left to the conductor’s gate.
- **Decisions** — Pass the original delimiter to URLSearchParams so it preserves a leading question mark belonging to the first key. Strictly validate raw query pairs before parsing with URLSearchParams. Capture time once per search and calculate sunset once per Friday city request. Pass the Israel date to the locked Hebcal constructor via its host-local civil date fields and compare the cutoff as an exact instant.
- **Shortcuts taken** — none.
- **Review fixes** — The checkpoint logged all five server tests passing. Its only failure was the browser results test at `web/test/results.test.mjs:48`, which timed out selecting the city after Vite logged `ENOTEMPTY` renaming `node_modules/.vite/deps_temp_d438da84` to `node_modules/.vite/deps`. The filters and results tests launch separate Vite instances with the same config and default cache while the full test command runs the files concurrently. The failing test uses Playwright responses for both API routes and never calls the ticket 03 server. Run alone, `node --test web/test/results.test.mjs` passed (1/1). At the retry base `cd36099`, the server tree matched the original implementation commit `eeaa6a7`. A fresh `node plans/discovery/verify.mjs test:server` exited 0 with 5 passing tests, no failures or skips, and `Verified project test:server`. The checkpoint evidence points to contention in the browser test tooling. On reopened base `5834b8b`, the original red `72e7bdd` was reachable through a merged side branch and absent from first-parent history. The new first-parent test-only commit `2a7170c` adds coverage without removing any assertions. There, `node plans/discovery/verify.mjs test` exited 1 solely on the raw `?city` query (HTTP 200 instead of 400), with 10 passes. The encoded variant already passed. With the parsing fix, `node plans/discovery/verify.mjs test:server` exited 0 with 5 passes, no skips, and `Verified project test:server`. Both variants returned HTTP 400 with the required body and no-store header. The full green Test remains with the conductor. Round 2: An archived source tree at `2a7170c` built on Node 24. Running `node --test --test-name-pattern="production search" server/dist/server/test/directory-search.test.js` exited 1 with one test, zero skips, and the exact `?city=bnei-brak` assertion (HTTP 200 versus 400). The conductor independently ran the full Test in clones. With a warm Vite cache, the red commit had 10 passes and that single assertion failure, and `1d5597c` had 11 passes, zero failures and zero skips. After clean dependency installs, both commits reproduced the browser Vite cache `ENOTEMPTY` rename race, with 9 passes each. Those cold full-suite runs are inconclusive for test-first verification. The fresh lane check `node plans/discovery/verify.mjs test:server` exited 0, with 5 passes, zero skips and `Verified project test:server`.
- **For later tickets** — The API reads fresh snapshots, projects approved records in fixture order, and accepts the contracted filters. Acceptance can import `createDirectoryApp` to supply an explicit data file and injected test clock or sunset.

- **Server story review fix** — On retry base `3a62c5c`, added a production HTTP test for `Σ` and `οσ` against `ΟΣ` in a name and a neighborhood, as well as normalized fullwidth punctuation and literal metacharacters. At test-only commit `ac307f4`, the full Test command exited 1 with 13 passes and one failure. The `Σ` search returned an empty list instead of the two expected IDs. The service now compiles one escaped pattern per keyword and uses ECMAScript Unicode simple case folding on NFKC-normalized text. With the test unchanged, `node plans/discovery/verify.mjs test:server` exited 0 with eight passes, zero failures or skips, and `Verified project test:server`. Lint exited 0 with `Verified project lint`. The full green Test remains with the conductor.

- **Review fixes, multi-character case folds** — The production HTTP regression covers both business names and neighborhoods with `Straße`, `STRAẞE`, and the queries `STRASSE` and `straße`. It also distinguishes default folding of dotless i and retains all Greek sigma and literal punctuation assertions. At test-only commit `9c29c76`, `node plans/discovery/verify.mjs test` exited 1 with 16 passes and one failure. `STRASSE` returned an empty list instead of both IDs.
- **Decisions** — Normalize with NFKC, fold per code point using built-in case conversions with default folding rules for Cherokee and dotless i, and compare with literal substring matching. This adds no runtime dependency. A comparison against Python's Unicode 17 casefold matched all 154,901 assigned, NFKC-stable characters checked.
- **Proof** — After the fix, `node plans/discovery/verify.mjs test:server` exited 0 with 8 passes, no skips, and `Verified project test:server`. Lint and typecheck exited 0 with their verification markers. The full green Test remains with the conductor.

- **Review fix, canonical equivalence after case folding** — The HTTP regression in `server/test/directory-search.test.ts` exercises `ΐ` and `Ϊ́` in both directions in names and neighborhoods. At test-only commit `b636d36` on claim `15d3693`, `node plans/discovery/verify.mjs test` exited 1 with 16 passes and one failure. The `Ϊ́name` query missed `atlas-bakery`.
- **Decision** — Apply NFC after folding in `server/src/directory.service.ts` so the keyword and both searchable fields have a common canonical form for literal substring comparison.
- **Proof** — `node plans/discovery/verify.mjs test:server` exited 0 with 8 passes, zero failures or skips, and `Verified project test:server`. Lint and typecheck exited 0 with their verification markers. The full green Test was left to the conductor's gate.

Handoff: Search normalizes folded keywords, names, and neighborhoods to NFC. Both directions of the accented Greek regression pass through the production HTTP endpoint.

## Review findings (round 1, checkpoint, gate (full))

the full gate failed at the checkpoint, and the conductor could not pin the failure below on one ticket (it changed between tickets, or appears only at HEAD). this ticket is the best guess: check first whether the failure comes from this ticket's change at all, and say so in your Answer if it does not. fix it on top of the code as it is now.

gate: output in [home]/.codex/visualizations/2026/12/17/01a283c2-69e6-78d1-a1f7-14a691f31a16/baatra-071/baatra/.feature-flow/state/gate-discovery.log
gate: attempt output in [home]/.codex/visualizations/2026/12/17/01a283c2-69e6-78d1-a1f7-14a691f31a16/baatra-071/baatra/.feature-flow/state/gate-attempts/gate-discovery.log.d/tmp7osv0acs.log
gate: Build: node plans/discovery/verify.mjs build
gate: Test: node plans/discovery/verify.mjs test
gate: Test failed after 33s. the last lines of its output:
[Nest] 32920  - 12/17/2026, 3:20:26 PM     LOG [RouterExplorer] Mapped {/api/cities, GET} route +0ms
[Nest] 32920  - 12/17/2026, 3:20:26 PM     LOG [RouterExplorer] Mapped {/api/search, GET} route +0ms
[Nest] 32920  - 12/17/2026, 3:20:26 PM     LOG [NestApplication] Nest application successfully started +1ms
✔ search reads the current snapshot and reports controlled failures (22.848417ms)
✔ server bootstrap serves the built HTML and asset and preserves API 404s (709.297458ms)
✔ web bootstrap renders the RTL page in Chromium on the server origin (603.520833ms)
✔ the rendered Hebrew directory has a city selector (813.0045ms)
✔ city gates search, restores a valid session choice and clears a stale one (644.182333ms)
✔ only the latest search renders and failures can retry with the same query (1004.984875ms)
3:20:26 PM [vite] (client) error while updating dependencies:
Error: ENOTEMPTY: directory not empty, rename '[home]/.codex/visualizations/2026/12/17/01a283c2-69e6-78d1-a1f7-14a691f31a16/baatra-071/baatra/node_modules/.vite/deps_temp_d438da84' -> '[home]/.codex/visualizations/2026/12/17/01a283c2-69e6-78d1-a1f7-14a691f31a16/baatra-071/baatra/node_modules/.vite/deps'
    at Object.renameSync (node:fs:1077:11)
    at Object.commit (file://[home]/.codex/visualizations/2026/12/17/01a283c2-69e6-78d1-a1f7-14a691f31a16/baatra-071/baatra/node_modules/vite/dist/node/chunks/node.js:30172:10)
    at commitProcessing (file://[home]/.codex/visualizations/2026/12/17/01a283c2-69e6-78d1-a1f7-14a691f31a16/baatra-071/baatra/node_modules/vite/dist/node/chunks/node.js:36826:28)
    at runOptimizer (file://[home]/.codex/visualizations/2026/12/17/01a283c2-69e6-78d1-a1f7-14a691f31a16/baatra-071/baatra/node_modules/vite/dist/node/chunks/node.js:36848:11)
    at onCrawlEnd (file://[home]/.codex/visualizations/2026/12/17/01a283c2-69e6-78d1-a1f7-14a691f31a16/baatra-071/baatra/node_modules/vite/dist/node/chunks/node.js:36966:5)
3:20:27 PM [vite] (client) dependencies optimized: react-dom/client, react, react/jsx-dev-runtime
✖ visual and economic results preserve filter state and stay usable by keyboard at phone width (30694.505375ms)
ℹ tests 11
ℹ suites 0
ℹ pass 10
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 31711.511208

✖ failing tests:

test at web/test/results.test.mjs:30:1
✖ visual and economic results preserve filter state and stay usable by keyboard at phone width (30694.505375ms)
  locator.selectOption: Timeout 30000ms exceeded.
  Call log:
    - waiting for getByRole('combobox', { name: 'העיר שלי' })

      at TestContext.<anonymous> ([home]/.codex/visualizations/2026/12/17/01a283c2-69e6-78d1-a1f7-14a691f31a16/baatra-071/baatra/web/test/results.test.mjs:48:14) {
    name: 'TimeoutError',
    log: [ "  - waiting for getByRole('combobox', { name: 'העיר שלי' })" ]
  }
npm failed: 1

## Review findings (round 1, test first)

no commit between base and HEAD changes only test files. Commit the failing test alone first, then the code. A test commit does not count when earlier commits already changed production files. If the test and the code are in one commit (or the test commit sits on top of code that is already there), recover: revert that commit, commit the test files alone, then restore the production files in a later commit (git checkout <the old commit> -- <paths>). Do not rewrite history.

## Review findings (round 2, test first)

inconclusive test-first proof at 2a7170ce0b (exit 1). Check the Test command, discovery and isolated dependencies. A missing runner or setup failure cannot prove a failing test.

## Rebuild

ticket 02 failed (story review of server); this ticket was built on it and is built again

## Review findings (round 1, checkpoint, story review of server)

FEATURE
- tickets met: 02, 03 (conductor-reported server checks, quality pass only)
1. major server/src/directory.service.ts:17 (ticket 03): The matcher uses simple Unicode case folding, so `STRASSE` misses an approved listing named `Straße`. Apply full Unicode case folding to the normalized query, name, and neighborhood before literal substring matching. Add an HTTP regression for a case fold that expands to multiple characters. (no rule)

ENGINEERING: {"action":"inform","summary":"Unicode keyword matching misses multi-character case folds","reason":"Node 24 reproduced a false negative for STRASSE against Straße using the production matcher expression"}
STATUS: fail
EVIDENCE: git log and git status confirmed clean HEAD c0bc1c9. The assigned server diff was inspected. A Node 24 probe returned false for STRASSE against Straße and true for the Greek sigma case already covered by the new test.
REVIEW: FAIL

FEATURE
- tickets met: 02, 03

STATUS: done
EVIDENCE: At c0bc1c9, `node plans/discovery/verify.mjs test:server` exited 0 with 8 passed and printed `Verified project test:server`. Additional search probes returned 400 for an encoded duplicate key, malformed UTF-8 and an embedded control character. The approved test command refreshed ignored build outputs. `git status --short` remained clean.
REVIEW: PASS

## Review findings (round 2, checkpoint, story review of server)

FEATURE
- tickets met: 02, 03 for the assigned integration and quality checks

STATUS: done
EVIDENCE: `git diff --check 49fb0d04..HEAD -- server` exited 0. A read-only loopback probe confirmed eight malformed queries returned 400 and a fullwidth keyword returned only the approved listing with `Cache-Control: no-store`.
REVIEW: PASS

FEATURE
- tickets met: 02 | NOT MET: 03: Unicode-normalized, case-insensitive keyword matching

1. blocker server/src/directory.service.ts:17 (ticket 03): Searching for `Ϊ́` misses a listing containing its lowercase equivalent `ΐ`. Case folding produces canonically equivalent but distinct code-point sequences, and the substring comparison treats them as different. Normalize both folded strings before matching and cover this pair in the HTTP test. (no rule)

ENGINEERING: {"action":"inform","summary":"Live search rejected encoded duplicate keys and malformed UTF-8 with HTTP 400.","reason":"Hostile input probes exercised the actual Nest endpoint."}
STATUS: fail
EVIDENCE: `node plans/discovery/verify.mjs test:server` exited 0 with 8 passes and printed `Verified project test:server`. A Node probe reproduced the mismatched fold sequences. The build produced artifacts under `server/dist` and `web/dist`.
REVIEW: FAIL
