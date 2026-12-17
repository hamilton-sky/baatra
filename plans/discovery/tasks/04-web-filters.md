# Build Hebrew city and filter interactions

Type: task
Status: claimed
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
