# Add the admin review page for the queue, approve and reject

Type: task
Status: resolved
Blocked by: 08
Test first: yes
Level: 3
Builder: frontend
Reviewer: security
Touches: web/src/pages/Admin.tsx, web/src/admin/admin-api.ts, web/src/admin/admin.css, web/test/admin.test.mjs

Add `web/src/pages/Admin.tsx` (new) (found by the existing glob for `/admin` and `/admin/...`) and the files in `web/src/admin/`. This is the only place the browser handles the admin token.

Sign-in: a password field `קוד גישה` and a button `כניסה`. The token is kept only in `sessionStorage` under one key and in React state, is sent only as `Authorization: Bearer <token>` to same-origin `/api/admin/...` through `admin-api.ts`, is never put in a URL, a log or the DOM after sign-in, and is removed on a 401 or 403 and when the tab closes. A 401 shows `יש להזין קוד גישה`, a 403 shows `אין הרשאה`; neither shows any listing data. After a successful `GET /api/admin/review` the page shows the heading `ממתינים לאישור`, one button per queue row (the name starts with the business name, then the Hebrew category label from the existing `categoryLabels` in `web/src/categories.tsx` (read-only import, for example `אוכל` for `food`), the city name, the submission time as 24-hour `HH:mm` in the Asia/Jerusalem time zone computed from the item's `createdAt` (for example `2026-07-01T06:00:00.000Z` shows `09:00` and `2026-01-15T06:00:00.000Z` shows `08:00`; format it with `Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Jerusalem' })`, so the result does not depend on the browser's own time zone and midnight shows `00:05`, not `24:05`; the existing `server/src/israel-hours.ts` is server code, so the web page does not import it) and the text `יש תמונה` when the listing has an image; no thumbnails) or `אין רישומים ממתינים`, rendering 200 rows without virtualization or paging and loading images with `loading="lazy"`. Opening a row loads `GET /api/admin/listings/:id` and shows every submitted field (including the category label and the WhatsApp phone), the image fetched with the bearer header and shown through an object URL named `תמונת העסק` (a plain `img src` cannot send the header), the buttons `אישור` and `דחייה` and a textarea `סיבת הדחייה`. `אישור` posts approve; `דחייה` is blocked in the browser with `יש להזין סיבת דחייה` when the reason is blank (the server rule still applies) and otherwise posts reject; the result shows `הרישום אושר` or `הרישום נדחה` in a `role="status"` region and the row leaves the queue; a 409 shows a Hebrew message and reloads the queue. The root has `dir="rtl"`, controls are at least 44px and all classes use the `lm-` prefix and logical properties.

## Not in this ticket

- Any change to the server routes or the admin guard.
- Editing a listing, zero-results dashboard, resubmission and an admin login screen with accounts.
- Persisting the token beyond the tab or any cookie.

## Done when

- `web/test/admin.test.mjs` (new) passes with tests named `admin page asks for the access code and shows the Hebrew 401 and 403 messages without data`, `admin page lists the queue and opens a listing with every field and the image` (it asserts that each queue row's accessible name contains the business name, the Hebrew category label, the city name, the `HH:mm` Israel time of its `createdAt` (one summer row at 06:00Z shows `09:00`, one winter row at 06:00Z shows `08:00`, with the browser context set to a different time zone such as `America/New_York`) and `יש תמונה` for a row with an image, and that the rows are in the order the API returned), `admin page approves and rejects and removes the row from the queue`, `admin page blocks an empty rejection reason in Hebrew`, `admin page keeps the token out of the DOM and sends it only as a bearer header to same origin api paths`, `admin page renders 200 queue rows in under 3 seconds` (timed from the click on `כניסה` until the 200th row button is visible) and `admin page is RTL at 320px with 44px controls and logical properties only` (the same assertions as the register form's tests in `web/test/register.test.mjs`); it uses a per-test Vite `cacheDir` and Playwright interception.
- All existing tests and the nine existing acceptance criteria still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test web/test/admin.test.mjs
exit 0
prints admin page blocks an empty rejection reason in Hebrew
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- spec.md § UI, § Interfaces (HTTP table, Hebrew strings), § Decisions (Admin identity)
- `web/src/discovery-api.ts` and `web/src/categories.tsx` (read-only: fetch and validation style; `categoryLabels`), `web/test/results.test.mjs` (test pattern)
- `web/src/main.tsx`, `web/src/routes.ts` (new in this feature, from an earlier ticket) and `web/src/moderation.css` from the page-routing ticket this one is blocked by

## Answer

- **Built**: `web/src/pages/Admin.tsx` (sign-in, queue, detail, approve and reject), `web/src/admin/admin-api.ts` (the only code that sends the bearer header; outcome union `ok | unauthorized | forbidden | conflict | failed`), `web/src/admin/admin.css`, `web/test/admin.test.mjs` (7 tests, committed first as `test(listing-moderation): 11 failing test`, which failed every test on the `module exists` assertion).
- **Proof**: `node --test --test-reporter=tap web/test/admin.test.mjs` on Node 24.24.0: `# pass 7`, `# fail 0`. `node plans/discovery/verify.mjs test`: `pass 99`, `fail 0`, `Verified project test`. `npx tsc --noEmit`, `npx eslint web` and `npm run lint` print nothing. The acceptance run was not run by the builder (left to the conductor).
- **Decisions**: the token lives in `sessionStorage` under `baatra-admin-token` and in React state only; the password input is unmounted after sign-in and cleared on submit. A blank code shows `יש להזין קוד גישה` without a request. The image URL is rebuilt from the id (`/api/admin/listings/:id/image`) instead of trusting `imageUrl`, so the header only goes to same-origin admin paths. The reject reason is sent trimmed. A 409 on a decision shows `הרישום כבר טופל. רשימת הממתינים עודכנה` and reloads the queue. Detail opens above the queue; the detail fields are stacked (not a two-column grid) so nothing overflows at 320px with a doubled root font size.
- **Shortcuts taken**: none.
- **For later tickets**: 14 should name `/admin/review` and that the access code is kept per tab in `sessionStorage`. Business names that contain `אישור` or `דחייה` would also match a name-substring button locator for those words; acceptance uses the business name for rows and exact-looking labels, so it does not clash today.
- **Handoff**: the admin page is done and tested at `/admin` and `/admin/review`; no server change was needed.
