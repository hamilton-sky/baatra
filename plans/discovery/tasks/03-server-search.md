# Serve approved search projections with Israel opening hours

Type: task
Status: claimed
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
