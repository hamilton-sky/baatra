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

- **Built** — Added `GET /api/search`, the directory service, the Nest test app factory, and Israel hours calculation. The production launcher and cities route use the same configured snapshot loader. Added production HTTP query tests in `directory-search.test.ts` and seam tests in `israel-hours.test.ts`.
- **Proof** — At test-only commit `72e7bdd`, `node plans/discovery/verify.mjs test` exited 1 with `404 !== 200` for search after the cities request returned HTTP 200. Three other tests passed. The test file is unchanged in the implementation commit. After implementation, `node plans/discovery/verify.mjs test:server` exited 0 with five passing tests, zero skips, and `Verified project test:server`. Coverage includes all fixture canaries, malformed and duplicate query inputs, public allowlists, both Friday dates and all three offsets, exact open and close edges, the earlier scheduled close, a holiday weekday, a closed weekend, a Pacific/Kiritimati process with differing UTC and Israel dates, invalid and throwing sunsets, and reloading and rejecting invalid snapshots. Lint and typecheck each exited 0 with their verification marker. Full green Test was left to the conductor’s gate.
- **Decisions** — Strictly validate raw query pairs before parsing with URLSearchParams. Capture time once per search and calculate sunset once per Friday city request. Pass the Israel date to the locked Hebcal constructor via its host-local civil date fields and compare the cutoff as an exact instant.
- **Shortcuts taken** — none.
- **For later tickets** — The API reads fresh snapshots, projects approved records in fixture order, and accepts the contracted filters. Acceptance can import `createDirectoryApp` to supply an explicit data file and injected test clock or sunset.

Handoff: The production search API and test seam are ready for verification. Friday tests can import the compiled directory app factory and then bind loopback port 0.
