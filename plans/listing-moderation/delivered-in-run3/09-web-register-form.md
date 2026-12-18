# Add the mobile Hebrew registration page and the page routing

Type: task
Status: resolved
Blocked by: 01, 04
Test first: yes
Level: 2
Builder: frontend
Reviewer: accessibility
Touches: web/src/main.tsx, web/src/routes.ts, web/src/pages/Register.tsx, web/src/register/register-api.ts, web/src/moderation.css, web/test/register.test.mjs

Routing without a router library. `web/src/routes.ts` maps `location.pathname` to a page name: `/register` to `Register`, `/listing/:id` to `Listing` and `/admin` or any `/admin/...` to `Admin`, else no page. `web/src/main.tsx` loads the page with `import.meta.glob('./pages/*.tsx')` (lazy, so the discovery bundle does not grow) and renders it with the route's id; when the route has no page file yet, or the path is anything else, it renders the existing `App` exactly as today. Pages for the other routes are added later as new files in `web/src/pages/` with no further edit here.

`Register.tsx` is the form from `spec.md` § UI and § Interfaces (Hebrew strings are exact): `dir="rtl"` on the form root, labelled controls, city options fetched from `GET /api/cities`, category options from the existing `categories` and `categoryLabels`, offset select with 60 selected, an optional `image` file input (`accept="image/jpeg,image/png"`). On submit it runs the shared `validateRegistration` for inline errors (`role="alert"`, `aria-describedby`, `aria-invalid`), checks the chosen image type and size before upload with the Hebrew image messages, then sends `multipart/form-data` to `POST /api/listings` through `register-api.ts` (same origin only, no other request) and maps 400 `fields`, 413, 415 and network failures to the Hebrew messages, treating the server as the authority. On 201 it shows the success message in a `role="status"` region and clears the form. `web/src/moderation.css` (new) (imported by the page) defines every class with the `lm-` prefix using logical properties only (`margin-inline`, `padding-block`, `inset-inline-start`, `text-align: start`), `rem` font sizes with a 16px base, and `min-height` and `min-width` of 44px on every interactive control, with no horizontal overflow at 320px even when the root font size is doubled.

## Not in this ticket

- The listing detail and admin pages (they add `Listing.tsx` and `Admin.tsx` later and reuse `moderation.css`).
- Serving the page shell for these paths from the server (a separate server ticket does that); this ticket's tests run on the Vite dev server, which falls back to `index.html`.
- Any change to `App.tsx`, `Results.tsx`, `styles.css` or the discovery pages.
- A link from the directory to the form, and the text-size setting.

## Done when

- `web/test/register.test.mjs` (new) passes with tests named `register form is Hebrew RTL, labelled, 44px and 16px at 320px`, `register form has no horizontal overflow when the root font size doubles`, `register form uses only logical properties in lm- rules`, `register form shows inline Hebrew errors and the server field errors`, `register form shows the Hebrew image type and size errors` and `register form submits multipart and shows the Hebrew success message`; it uses a per-test Vite `cacheDir` like `web/test/results.test.mjs` and intercepts the API with Playwright.
- All existing tests and the nine existing acceptance criteria still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test web/test/register.test.mjs
exit 0
prints register form uses only logical properties in lm- rules
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- spec.md § UI, § Interfaces (Hebrew strings), § Decisions (Routing without a router), § Edge cases
- `web/src/App.tsx`, `web/src/discovery-api.ts`, `web/src/categories.tsx`, `web/src/styles.css` (read-only: conventions); `web/test/results.test.mjs` (the Vite `cacheDir` and Playwright pattern)
- `shared/moderation.ts` (new in this feature, from an earlier ticket) and the registration endpoint from the tickets this one is blocked by

## Answer

**Built**: `web/src/routes.ts` (pure pathname-to-route mapper), `web/src/main.tsx` (lazy `import.meta.glob('./pages/*.tsx')`, falls back to `App`), `web/src/pages/Register.tsx` (default export), `web/src/register/register-api.ts`, `web/src/moderation.css`, `web/test/register.test.mjs` (test-only commit 4668055).

**Proof**:
- `node --test --test-reporter=tap web/test/register.test.mjs`: `# pass 6`, `# fail 0` (it failed all 6 by the `module exists` assertion at the test-only commit).
- `node plans/discovery/verify.mjs test`: exit 0, printed `Verified project test`.
- `node plans/discovery/acceptance/run.mjs`: `"failed":[]`, nine of nine passed.
- `npm run typecheck` and `npm run lint`: no output, exit 0.

**Decisions**: pages are default exports so `lazy()` takes the glob module directly. Cities reuse `getCities` from `discovery-api.ts`. The raw form values are validated with `validateRegistration` and the raw `FormData` is posted (server normalizes and stays the authority). An empty file input is dropped from the body. The status region always exists so screen readers announce the success. Focus moves to the first invalid control on a failed submit. Time inputs are `type="time"`; phones are `dir="ltr"` with `text-align: end`.

**Shortcuts taken**: none. The test does not `import()` the module (it is a browser page, not a Node module); it asserts the page file exists and runs it in Vite.

**For later tickets**: pages `Listing.tsx` and `Admin.tsx` are picked up by the glob with no edit to `main.tsx`; each must `export default` a component taking `{ id?: string }` and may import `../moderation.css`. The `lm-` rules there may only use logical properties.

Handoff: Ticket 09 is done: `/register` renders the form and posts multipart to `/api/listings`; routing for `Listing` and `Admin` is ready for new files in `web/src/pages/`.
