# Plan: the list of searches that found nothing

Story 1.8 (FR21) and the third criterion of Story 2.4 (FR23) in `Docs/bmad/epics.md`.

## Goal

At `/admin/zero-results` an admin sees which categories people look for in which city without finding a business, the most frequent first, and can filter by city. Every search that finds nothing is stored for this, with its category, city and time.

## Choices to check before you merge

1. **"Open now" searches count too.** You asked for every search, so a search with "open now" on also counts. At night and on Shabbat it finds nothing even where there are businesses, and that raises the count. If you don't want this, say so before you merge: rows that are already stored can't be told apart later.
2. **A search without a category** is stored with an empty category. The list shows it as its own row for each city, `ללא קטגוריה`. We don't guess a category from the typed words.
3. **The typed words are not stored.** FR23 names only category, city and time, and people can type a name or a phone number. So a `ללא קטגוריה` row tells you that something is missing in a city, but not what. The example in the PRD, where typing "קייטרינג" is stored as "catering", won't work: catering isn't one of the five categories.
4. **The search waits half a second after the last letter.** Today every letter starts a search. I typed "קייטרינג" in the running app and it sent 8 searches that found nothing, so one person would count as 8. With the pause it is 1. The city, the categories and "open now" still search at once. Someone who stops typing for longer than half a second in the middle of a word still counts twice.
5. **The count covers all time.** A gap stays in the list after you've found a business for it. The time is stored, so a filter such as "this week" can be added later.
6. **The page itself opens for everyone, the data doesn't.** Without a valid code you see only the sign-in form, and the data request answers 401 or 403. `/admin/review` already works like this.

## Done when

"The new tests" are `server/test/zero-results.test.ts` and `web/test/zero-results.test.mjs`. The examples use the data in `server/data/directory.json`.

1. `GET /api/search?city=jerusalem&category=fashion` still answers 200 with `{"results":[]}` and adds exactly one row: `fashion`, `jerusalem` and the time of the search in UTC. `GET /api/search?city=jerusalem&q=zzz` adds one row with an empty category (NULL). The table has no other columns than `id`, `category`, `city` and `searched_at`.
2. Nothing is stored for a search that finds a business, a wrong search or an unknown city (400), or when the directory file can't be read (503).
3. When storing fails, the search still answers 200 with `{"results":[]}`, and the server writes one warning without the search words.
4. `GET /api/admin/zero-results` with a valid code answers `{ items: [{ category, city, cityName, count }] }`, the highest count first. Equal counts are sorted by city id, then by category, with the empty category first. A city that is no longer in the directory shows its id as its name.
5. The same request without a code answers 401 and with a wrong code 403. Both answers hold only the error, no row, and have `Cache-Control: no-store`.
6. In Chromium at 320 px, the page after sign-in has the title `חיפושים ללא תוצאות`, a filter named `עיר` and a table with `קטגוריה`, `עיר` and `מספר חיפושים` in the order of line 4. Choosing a city leaves only that city's rows, in the same order, and `כל הערים` brings all rows back. The page doesn't scroll sideways, and every control is at least 44 by 44 px and has a name.
7. With nothing stored, the page shows `אין עדיין חיפושים ללא תוצאות`, without a table, a filter or an error. When loading fails, it shows `לא הצלחנו לטעון את הנתונים. נסו שוב`.
8. In Chromium, typing "קייטרינג" with 150 ms between the letters sends one search with `q`. Choosing a category or "open now" right after typing sends one search at once, with the typed word in it. This test is in `web/test/filters.test.mjs`.
9. A database file from before this change, with a pending listing and an approved listing with an image, opens with the new code. All its rows are the same, the new table is empty, and `schema_migrations` holds versions 1 and 2. Opening it again changes nothing. After that, the code of commit `62e0cb0` still starts on the same file and shows the approved listing in the search.
10. What works today still works: `npm test`, `npm run typecheck` and `npm run lint` pass with nothing skipped, and `node plans/listing-moderation/acceptance/run.mjs` passes 26 of 26. `web/test/admin.test.mjs` passes unchanged, because the sign-in form moves to its own file.

## Files

Server and shared:
- `server/src/moderation/migrations.ts` (protected): step 2, the new table and its index.
- `server/src/moderation/registry.ts` (protected): one method that stores a row and one that returns the grouped counts. All SQL is in this file today.
- `server/src/directory.service.ts` (protected): `search` stores a row when the result is empty.
- `server/src/moderation/admin.controller.ts` (protected): the route `GET /api/admin/zero-results`, behind the existing guard.
- `shared/moderation.ts` (protected): the type of one row in the list.

Web:
- `web/src/App.tsx`: the half-second pause while typing.
- `web/src/routes.ts`: `/admin/zero-results` opens the new page. Other `/admin` addresses stay as they are.
- `web/src/pages/ZeroResults.tsx` (new): the page.
- `web/src/admin/SignIn.tsx` (new, in a protected folder): the sign-in form and the stored code, moved out of `Admin.tsx`.
- `web/src/pages/Admin.tsx` (protected): uses `SignIn.tsx`. Nothing changes for the admin.
- `web/src/admin/admin-api.ts` (protected): the request for the list.
- `web/src/admin/admin.css` (protected): the style of the table.

Tests and docs:
- `server/test/zero-results.test.ts` (new): lines 1 to 5 and 9.
- `web/test/zero-results.test.mjs` (new): lines 5 to 7.
- `web/test/filters.test.mjs`: the new test for line 8. The test "only the latest search renders" also gets a wait until the search for `old` was really sent. Without it the test would still pass, but `old` would never be sent and the test would prove nothing.
- `server/test/registry.test.ts`: the exact number of migrations in the first test goes from 1 to 2.
- `README.md`: the new page, what the database file now also stores, copying the file before the first start, and the limits from "Not included".

No test is removed or skipped, and no package is added.

## Stored data

- **What is there today:** the SQLite file from `DIRECTORY_DB_FILE`, at version 1, with listings, images and notifications. Without that setting everything is kept in memory and lost on exit, and that will be true for these rows too. The README says that nothing is live yet and all data is synthetic.
- **What changes:** one new, empty table. No existing row is read or changed, so there is nothing to convert, no odd rows, and no dry run. Older searches were never stored and can't be added.

  ```sql
  CREATE TABLE zero_result_searches (
    id INTEGER PRIMARY KEY,
    category TEXT,
    city TEXT NOT NULL,
    searched_at TEXT NOT NULL
  );
  CREATE INDEX zero_result_searches_city_category ON zero_result_searches (city, category);
  ```

- **What starts it:** the first `npm start` with the new code on a database file, by itself, in one transaction. Merging alone starts nothing. A second start skips it.
- **The way back:** start the old code on the same file. It ignores the new table. In a trial, today's code opened such a file and read its listing. There is no point of no return.
- **Before the first start on a file you want to keep:** stop the server and copy the file, with the `-wal` and `-shm` files next to it if they exist.

## Not included

- The message for the searcher and the opt-in with a phone number (the rest of Story 2.4), and phone taps (FR22).
- A filter by period, removing old rows, and an export.
- A link between `/admin/review` and `/admin/zero-results`. The admin types the address, as for `/admin/review` today.
- Protection against someone who sends many searches to push up a count. The search is public and has no rate limit, which is already a known limit in the README.

## The way I chose

**The server stores the row at the end of `search`.** There it already knows the checked city and category and that nothing was found. The list is counted by the database on every request: in a trial, 200,000 rows took 12 ms. The city filter works in the browser on the list that is already loaded. It offers only cities that are in the list, sorted by name.

Two details for the builder:
- In `App.tsx`, wait only when nothing but the typed word changed. Send every other change directly, not through `setTimeout(..., 0)`: with that, the existing acceptance test `economic-results` failed in my trial. Sent directly, all 26 acceptance tests passed.
- Storing is in a `try` with `console.warn`, like a failed notification in `dispatcher.ts`. The searcher must get an answer also when the database can't write.

**Rejected: the browser reports an empty result to a new address.** It would leave the search box as it is, because the browser could wait before it reports. But anyone could then report searches that never happened, a search from outside our page would be missed, and FR23 asks for storing when the search completes on the server.

**Also rejected: storing every search as it comes today,** without the pause. Long words would then rank above frequent ones.
