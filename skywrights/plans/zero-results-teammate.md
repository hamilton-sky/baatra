# Plan: zero-results-teammate

Story 1.8 (FR21) and the third criterion of Story 2.4 (FR23) in `Docs/bmad/epics.md`.

## Goal

An admin opens `/admin/zero-results` and sees which category and city people searched without finding anything, the most frequent first, and can narrow the list to one city. The server stores every such search, so the list fills by itself.

## Done when

- `npm test` passes with a new server test in which a search that finds nothing (`/api/search?city=jerusalem&category=fashion`) adds one row to `zero_result_events` with category `fashion`, city `jerusalem` and the time of the search. The same search again adds a second row. A search without a category adds a row with an empty (NULL) category.
- The same test file shows that nothing is stored for a search with results, or for one answered with 400 (unknown city, unknown category, missing city) or 503 (directory file unavailable).
- The same test file shows that a search that finds nothing still answers 200 with `{"results":[]}` when the event can't be stored (the test drops the table first). The server log then has one error line, without the search word.
- `GET /api/admin/zero-results` with an admin token answers `{"items":[{category, city, cityName, count}]}`, one item per category and city, highest count first. Equal counts are ordered by city id, then category, with "no category" first. With no events it answers `{"items":[]}`. A city that is no longer in the directory file shows its id as its name.
- `GET /api/admin/zero-results` answers 401 without a token and 403 with a wrong one. Neither body contains `items`.
- A new browser test signs in at `/admin/zero-results` and sees the table with category, city and count in the order the server sent. Rows without a category say `ללא קטגוריה`. Choosing a city leaves only that city's rows in the same order, and `כל הערים` brings all rows back.
- The same browser test sees `עדיין אין חיפושים ללא תוצאות` and no table when there are no events, and the existing Hebrew messages for a missing code, a wrong code and a failed load. At 320 px the page has no sideways scroll, and its controls are at least 44 px.
- A server test opens a database file that has only migration 1 and one listing: after opening, the listing is unchanged, `schema_migrations` holds versions 1 and 2, and `zero_result_events` is empty. Opening it again changes nothing.
- By hand, for the way back: build `main` as it is before this change and start it on a synthetic database file the new version has already opened. It starts, `/api/search?city=bnei-brak` answers 200, and a listing registered earlier is still in `/api/admin/review`.
- What exists still works: `npm run typecheck` and `npm run lint` pass, `node plans/listing-moderation/acceptance/run.mjs` ends with status `passed`, and `/admin/review` still shows the review queue (`web/test/admin.test.mjs` passes unchanged).

## Files

- `server/src/moderation/migrations.ts` (protected): append migration 2, the table `zero_result_events`. Migration 1 is not edited.
- `server/src/moderation/registry.ts` (protected): one method that stores an event and one that returns the grouped counts.
- `server/src/directory.service.ts` (protected): `search` stores an event when it finds nothing.
- `server/src/moderation/admin.controller.ts` (protected): `GET /api/admin/zero-results`, behind the existing `AdminGuard`.
- `shared/moderation.ts` (protected): the type of one row in the answer.
- `web/src/admin/admin-api.ts` (protected): fetch and check the answer.
- `web/src/admin/ZeroResults.tsx` (new, in a protected folder): the table, the city filter and the empty state.
- `web/src/pages/Admin.tsx` (protected): after the existing sign-in, show the new view at `/admin/zero-results` and the review queue at every other admin address.
- `web/src/admin/admin.css` (protected): styles for the table.
- `server/test/zero-results.test.ts` (new): the server tests above.
- `server/test/registry.test.ts`: the test "registry applies migrations once and keeps rows across reopen" expects exactly 1 row in `schema_migrations`. That becomes exactly 2, because there are now two migrations. It stays an exact count, and no other line changes.
- `web/test/zero-results.test.mjs` (new): the browser tests above.
- `README.md`: the new page, what is stored, and how the counts must be read.

No test is removed or skipped. No package is added.

## Stored data

- **Today:** the SQLite file named by `DIRECTORY_DB_FILE` has listings, images and notifications. Nothing about searches is stored, so there are no old rows to convert, no odd rows and no script. Past searches can't be recovered: counting starts with this release.
- **New table `zero_result_events`:** `id` (integer key), `category` (may be NULL), `city` (the city id, required), `created_at` (ISO time in UTC, like the other tables). It has no search word, phone number, IP address or anything else about the searcher.
- **What starts it:** the server applies new migrations by itself when it starts. **So the first start after the merge adds the table.** It doesn't touch an existing table or row. Copy the database file first if it holds anything you want to keep.
- **Old and new code together:** the old code ignores a table and a migration number it doesn't know, so one step is enough.
- **The way back:** start the previous version on the same file. The table stays and does no harm. There is no point of no return; deleting the table later would lose only the counts.

## Choices where the documents are open (all assumptions)

- **A search without a category** is stored without one and gets its own row per city, `ללא קטגוריה`. Dropping it would break "every search", and guessing a category from the search word would be unreliable.
- **"Every search" is taken literally:** each request to `/api/search` that finds nothing counts once, also with a search word or "open now". So a row can mean "no such business name" or "nothing open now", not only "no business in this category".
- **Typing counts more than once.** The search page sends a request on every keystroke, so one person typing a six-letter word that matches nothing can add up to six events. Counts show where demand is, not how many people searched. If you want one event per finished word, the search page needs a short wait after typing. That changes what searchers experience, so it isn't in this plan.
- **A failed write never breaks a search:** the searcher gets the normal empty answer and the server logs the error.
- **401 and 403 come from the data address,** `/api/admin/zero-results`. The page itself loads for everyone and shows only the sign-in form, as `/admin/review` does today.
- **The city filter lists only cities that have events,** and starts at all cities after a reload.

## Not included

- The message the searcher sees and the opt-in with a phone number (the rest of Story 2.4).
- Any change to the search page, including a wait while typing.
- Storing the search word or "open now", a date range, a chart or an export.
- Deleting old events. The table grows with each such search, and there is no rate limit today, so anyone can inflate the counts. The README will say so.
- A link between `/admin/review` and `/admin/zero-results`. The admin types the address, as today; the sign-in is shared within one browser tab.
- New criteria in `plans/`, which holds the approved tests of earlier work.

## The way chosen

One row per search in the existing database, written by the server inside `search`, and grouped when the admin opens the page. The answer has at most one row per category and city, so the page filters by city itself, without a second request or a parameter to check.

**Rejected: one counter per category and city,** raised on each search. It would stay small, but it loses the time of each search, which FR23 asks for, and "this week" could never be answered later.

**Also rejected: a separate page with its own sign-in.** It would copy the sign-in code; one view inside the existing admin page reuses it.
