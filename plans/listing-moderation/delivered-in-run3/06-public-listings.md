# Publish approved listings through search, detail and image routes

Type: task
Status: resolved
Blocked by: 01, 12
Test first: yes
Level: 3
Builder: backend
Reviewer: api-compatibility
Touches: server/src/directory.service.ts, server/src/listings/listings.controller.ts, server/src/listings/listings.module.ts, server/test/listings.test.ts

Make approved registry rows discoverable and add the public read routes. This is the privacy boundary for pending and rejected listings.

Search: in `DirectoryService.search`, after the existing fixture loop, append the registry's approved listings (`Registry.approved()`) that match the same city, category and keyword filters, built as `DirectoryListing` values (`approval: 'approved'`, `illustration` equal to the category, hours map for ISO days 7, 1, 2, 3, 4 and 5 set to the stored `hours_open` and `hours_close`, Saturday absent, `fridayOffsetMinutes` from the stored offset) and run through the same `hoursForSearch` function, so open-now, Friday closing and sunset failure behave exactly as for fixture rows. The result keys stay the existing nine, fixture rows keep their order and come first, and the clock is still read once per search. Do not change `directory.data.ts` or the fixture validator.

Detail: add `PublicListingsModule`'s `ListingsController` with `GET /api/listings/:id` returning `ListingDetail` from `shared/moderation.ts` (new in this feature, from an earlier ticket) for an approved fixture or registry listing (`status` and `hours` from `hoursForSearch` for now, `schedule` listing exactly the days present in the hours map as `{ day, opens, closes }` in the order 7, 1, 2, 3, 4, 5 (a fixture listing, whose hours cover days 1 to 5, gives five entries and a registered listing six), `fridayOffsetMinutes` effective value, `imageUrl` `'/api/listings/:id/image'` only when the registry holds an image, otherwise null) and `GET /api/listings/:id/image` serving approved registry images with the sniffed `Content-Type`, `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`. A pending, rejected, unknown or malformed id, a registry listing whose city is no longer in the snapshot, and a fixture row that is not approved all answer the identical 404 `{ "error": "not_found" }`. An unreadable snapshot is 503 `directory_unavailable`. No response from these routes contains the submitter phone, the reviewer, the rejection reason or the status of a non-approved listing.

Dispatcher isolation: every test in this ticket's new test file that starts the app passes `dispatchIntervalMs: 0` (spec.md § Interfaces, `DirectoryOptions`) unless it tests delivery, which this ticket does not. Without it, a notification ticket built earlier would start a one second timer that flips the `pending` outbox rows these tests assert on to `sent` and reads the injected clock, which breaks the "stays pending" and clock-read-count assertions.

## Not in this ticket

- The registration and admin routes that create and approve registry rows (this ticket's tests call the registry directly to put rows in each state).
- A link from search result cards to the detail page, and the detail page itself (web work in later tickets).
- SEO markup, JSON-LD and server-side rendering.

## Done when

- `server/test/listings.test.ts` (new) passes with tests named `search returns approved registered listings with exactly the existing result keys`, `search never returns pending or rejected registered listings`, `detail returns the full approved listing for registered and fixture ids` (asserting five schedule entries for a fixture id and six for a registered id), `detail and image answer an identical 404 for pending, rejected and unknown ids`, `detail shows closing time as sunset minus the per-business offset on a fixed Friday and static hours when sunset fails` and `public responses never contain the submitter phone`.
- Every app these tests start sets `dispatchIntervalMs: 0`, so the `notification_outbox` rows they read stay `pending` and the clock is read only as asserted.
- The existing search tests and `israel-hours.test.ts` pass unchanged, including the clock-read count and the pinned result keys.
- The nine existing acceptance criteria still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/listings.test.js
exit 0
prints detail and image answer an identical 404 for pending, rejected and unknown ids
$ node -e "if(!require('node:fs').readFileSync('server/dist/server/test/listings.test.js','utf8').includes('dispatchIntervalMs: 0'))process.exit(1);console.log('dispatcher timer off in tests')"
exit 0
prints dispatcher timer off in tests
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- spec.md § Interfaces (HTTP table, `ListingDetail`), § Decisions (Reconciling the JSON directory, Hours model, Detail page), § Edge cases
- `server/src/directory.service.ts`, `server/src/israel-hours.ts` (`hoursForSearch`), `server/test/directory-search.test.ts` and `server/test/israel-hours.test.ts` (read-only: pinned keys, clock reads)

## Answer

**Built**: `server/src/directory.service.ts` (registry rows appended to search; `detail` and `image` methods; 404 helper), `server/src/listings/listings.controller.ts` (new, `GET /api/listings/:id` and `/:id/image`), `server/src/listings/listings.module.ts` (registers the controller), `server/test/listings.test.ts` (new, six tests, test-only commit first).

**Proof**:
- `node --test server/dist/server/test/listings.test.js`: pass 6, fail 0 (the test-only commit failed all six by the `module exists` assertion).
- `node plans/discovery/verify.mjs test`: tests 57, pass 57, fail 0, prints `Verified project test` (includes existing search tests and `israel-hours.test.ts` unchanged).
- `dispatchIntervalMs: 0` is in the compiled test (`start()` helper); the listings tests pass with it.
- `node plans/discovery/acceptance/run.mjs`: executed 9, passed 9, `"failed":[]`.
- `npx eslint server shared`: clean.

**Decisions**: registered rows are mapped to `DirectoryListing` and concatenated after the fixture rows, so the existing loop, filters and `hoursForSearch` apply unchanged (one clock read). Detail and image share one `approved()` lookup (fixture id first, then registry), so every non-approved, unknown, malformed or city-less case is the same `not_found` 404. The 404 body type is local because `DirectoryError` lives in `shared/` (outside Touches). Image is sent as a `StreamableFile` with its stored type; `Cache-Control: no-store` also holds on the 404s (tested).

**Shortcuts taken**: none.

**For later tickets**: `DirectoryError` in `shared/discovery.ts` does not list `not_found`; add it if web code needs to type the 404. `schedule` for a detail response is derived from the hours map in order 7,1,2,3,4,5.

Handoff: Public search, detail and image routes are live for approved registry and fixture listings; pending, rejected, unknown and city-less ids all return the identical 404. Web tickets can link to `/api/listings/:id` and use `imageUrl`.
