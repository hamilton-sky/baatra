# Build Hebrew city and filter interactions

Type: task
Status: submitted
Blocked by: 01
Test first: yes
Level: 2
Story: web
Builder: frontend
Touches: README.md, web/src/App.tsx, web/src/main.tsx, web/src/styles.css, web/src/discovery-api.ts, web/src/categories.tsx, web/test/filters.test.mjs

First commit only a Chromium test under web/test/ that opens the runnable bootstrap page and asserts the city selector exists. The browser must load the valid shell successfully; a missing selector is the intended product assertion failure. Then build the single page with native Hebrew city selection, valid session restore, five labeled categories, keyword and Open Now. Defer search until a valid city choice. Use relative endpoints and manage stale or aborted requests, malformed responses, loading, empty and retry via one shared status region. Keep latest filters across retries. Provide an accessible compact interim results summary. Test browser interaction through Vite with stubbed same-origin endpoints for independent development, including failed and out-of-order responses, storage and keyboard. Use an isolated dynamic port and always tear down. Add the runnable project README for the fixed install/build/test/typecheck/lint/start commands, Chromium provisioning, local URL, server-only fixture replacement, and pending launch work. Gate final acceptance uses the real server.

## Not in this ticket

- Styled result cards, text table and local artwork are the second web slice.

## Done when

- `node plans/discovery/verify.mjs test:web` exits 0 and prints `Verified project test:web`.

```check
$ node plans/discovery/verify.mjs test:web
exit 0
prints Verified project test:web
needs Chromium
```

## Reference

- spec.md and commands.md

## Answer

- **Built** — A Hebrew RTL discovery page with a native city selector, five original category icons, combined filters, request validation, session restore, one persistent status region and a compact results list. Added setup and fixture instructions to the README.
- **Proof** — At `5cbe2eb`, `node plans/discovery/verify.mjs test:web` loaded the RTL shell in Chromium and failed on the missing city selector (0 versus 1). The final run exited 0 with 3 passing Chromium tests, zero skips and `Verified project test:web`. Coverage included keyboard category selection and visible focus, a 320px viewport without overflow, session reload and invalidation, combined query parameters, out-of-order results, malformed responses and filtered retry. The typecheck and lint wrappers also exited 0 and printed their verification lines. The full Test command was left to the conductor's gate.
- **Decisions** — Store only the city in the session and restore it after validating the current city response. Use relative fetches with abort controllers and query-keyed results. Keep the city scene inline so it adds no image request.
- **Shortcuts taken** — none.
- **Review fixes** — The field strips Unicode control characters and limits the trimmed keyword to 100 Unicode code points. Chromium reproduced all three failures at test-only commit `c53ae8a` and passed all seven web tests after the fix, with zero skips and `Verified project test:web`. Typecheck and lint also passed.
- **For later tickets** — Replace the interim list in `App.tsx` with the two result views. Keep mode state independent of search and preserve the status region, filter controls and original result order.

Handoff: The city and filter flow is ready for verification. Ticket 05 should enter a keyword before toggling to Economic mode, verify that the keyword survives the toggle, and return a previously unseen illustration in a later result while checking for zero image requests.
