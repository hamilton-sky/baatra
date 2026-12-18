# Make the registration page read the 201 answer so the response completes

Type: task
Status: open
Blocked by: —
Test first: yes
Level: 3
Builder: frontend
Reviewer: accessibility
Touches: web/src/register/register-api.ts, web/test/register-body.test.mjs

The listing-moderation acceptance run stops on `reg-creates-pending`: the browser test reads the JSON body of `POST /api/listings` with Playwright's `response.json()`, and that call never returns. The cause is in the page, not the server. `submitListing` in `web/src/register/register-api.ts` checks `response.status === 201` and returns without reading the body. The server sends `Cache-Control: no-store` (a privacy rule of the spec), and Chromium never completes or retains the body of an unread `no-store` response, so a test that reads it waits forever. The page itself works: the success message shows.

Change `submitListing` so that on a 201 it reads the response body (for example `await response.text()`, ignoring a failure to read) before it returns `{ kind: 'created' }`, and so that every other status it handles also finishes reading the body (the 400 branch already does). Do not change what the page shows, do not change the outcome union, and do not change the server.

## Not in this ticket

- Any server, guard or acceptance-suite change.
- A different success message or any change to the Hebrew strings.

## Done when

- `web/test/register-body.test.mjs` (new) passes with a test named `the register form reads the 201 answer body so the response completes`. It opens `/register` in Chromium through Vite (copy the harness of `web/test/register.test.mjs`, with its own `node_modules/.vite-regbody-` cache directory), mocks the API with `page.route`, wraps `window.fetch` in an init script that remembers each response, submits a valid form and, once the Hebrew success message shows, asserts that the remembered `POST /api/listings` response has `bodyUsed === true`.
- All existing tests and the nine existing acceptance criteria still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test web/test/register-body.test.mjs
exit 0
prints the register form reads the 201 answer body so the response completes
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- `web/src/register/register-api.ts`, `web/src/pages/Register.tsx`, `web/test/register.test.mjs` (the Vite `cacheDir` and Playwright pattern)
- `plans/listing-moderation/acceptance/story_1_register_a_listing.test.mjs` (`reg-creates-pending`, the browser test that hangs)

## Answer
