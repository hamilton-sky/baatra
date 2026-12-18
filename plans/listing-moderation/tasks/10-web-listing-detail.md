# Add the public listing detail page

Type: task
Status: resolved
Blocked by: 06, 09
Test first: yes
Level: 2
Builder: frontend
Reviewer: accessibility
Touches: web/src/pages/Listing.tsx, web/src/listing/listing-api.ts, web/src/listing/listing.css, web/test/listing.test.mjs

Add `web/src/pages/Listing.tsx` (new), found by the existing glob in `web/src/main.tsx` for `/listing/:id`, so no existing file changes. It fetches `GET /api/listings/<id>` once through `listing-api.ts` (same origin only), validates the response shape the way `discovery-api.ts` validates search results (reuse the same phone, time and status rules), and renders in a root with `dir="rtl"` using `lm-` classes from `moderation.css` plus `listing.css` (logical properties only, 44px targets): the business name as the heading, the category label and `neighborhood · cityName` in `bdi`, the open status with the existing Hebrew labels, today's hours as `<bdi dir="ltr">08:00–22:00</bdi>` or `סגור היום`, a `חיוג` link with the `tel:` phone, a table named `שעות פעילות` with the weekly `schedule` using Hebrew day names, the text `סגירה בערב שבת {n} דקות לפני השקיעה` from `fridayOffsetMinutes`, an extra small note `שעת סגירת שישי לא זמינה` when `hours.fridayClosingAvailable` is false (static hours only, no error state), and the image with the accessible name `תמונת העסק` when `imageUrl` is not null. A 404 shows `העסק לא נמצא`; a network or shape failure shows the existing style retryable Hebrew error. No login, no external request.

## Not in this ticket

- A link from search result cards to this page; `Results.tsx` is not touched.
- Head tags, Open Graph, JSON-LD and server-side rendering.
- The route table and glob loader (already in place).

## Done when

- `web/test/listing.test.mjs` (new) passes with tests named `listing page renders the full approved listing in RTL with a tel link`, `listing page shows the weekly schedule and the per-business Erev Shabbat offset`, `listing page shows static hours without an error when Friday closing is unavailable`, `listing page shows the Hebrew not found message for a 404`, `listing page makes only same origin requests` and `listing page is RTL at 320px with 44px targets and logical properties only` (the same assertions as the register form's RTL, 44px and logical-property tests in `web/test/register.test.mjs`, applied to this page); it uses a per-test Vite `cacheDir` and Playwright interception.
- All existing tests and the nine existing acceptance criteria still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test web/test/listing.test.mjs
exit 0
prints listing page shows the Hebrew not found message for a 404
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- spec.md § Interfaces (`ListingDetail`, Hebrew strings), § Decisions (Detail page)
- `web/src/Results.tsx` (read-only: status labels, `CallLink`, `bdi` use), `web/src/discovery-api.ts` (read-only: validation style), `web/test/results.test.mjs` (test pattern)
- `web/src/main.tsx`, `web/src/routes.ts` (new in this feature, from an earlier ticket) and `web/src/moderation.css` from the page-routing ticket this one is blocked by

## Answer

- **Built**: `web/src/pages/Listing.tsx`, `web/src/listing/listing-api.ts` (`getListing` returns ok, notFound or failed; shape rules redeclared locally because `discovery-api.ts` keeps its validators private), `web/src/listing/listing.css`, `web/test/listing.test.mjs`.
- **Proof**: `node --test --test-reporter=tap web/test/listing.test.mjs` printed `# pass 7`, `# fail 0` (the test-only commit failed 7 of 7 on `module exists`); `node plans/discovery/verify.mjs test` printed `Verified project test`; `node plans/discovery/acceptance/run.mjs` printed `"failed":[]`; typecheck, lint and build each printed `Verified project ...`. The whole Test command is the conductor's gate.
- **Decisions**: schedule times in the table are plain `td.lm-ltr` cells, not `bdi dir="ltr"`, so today's hours stay the only `bdi[dir="ltr"]` with that text (the acceptance test filters on it). The call link has no `aria-label` so its name is exactly `חיוג`. Retry error text is `לא הצלחנו לטעון את העסק. נסו שוב` with a `ניסיון חוזר` button (`lm-submit` for the 44px target). Added a seventh test for that retry path.
- **Shortcuts taken**: none.
- **For later tickets**: the 404 text is an `h1`; a non-404 status or invalid shape is the retryable error.
- **Handoff**: the public `/listing/:id` page is done and pinned by `web/test/listing.test.mjs`; nothing further is needed from it.
