# Learnings: listing-moderation

Things a fresh worker would otherwise waste time rediscovering: a command that works, a
trap, a quirk of the environment. Append one or two lines, newest last, tagged with your
ticket number. Never edit or delete another line. Keep it short; a human prunes it.
(04) /usr/bin/git lint runs on test files too: an unused destructured var fails npm run lint, so fix it in the test-only commit (the feature commit may not touch it).
(05) A test that builds `new NotificationDispatcher(registry, options)` directly with `dispatchIntervalMs: 0` and calls `runDue()` on an injected clock needs no Nest app; `Registry.markFailed` increments `attempts` itself, so pass the next time, not a count.
(09) Vite web tests: use a distinct `node_modules/.vite-<name>-` cacheDir prefix per test file; `node --test --test-reporter=tap` prints the `# pass` counts that `verify.mjs test` hides.
(10) Public detail acceptance filters `bdi[dir="ltr"]` by the hours text, so never repeat that markup in the schedule table (strict locator).
(16) Nest registers its default body parser before module middleware, so pre-parse auth needs `bodyParser: false` and `app.useBodyParser(...)` after `app.use(...)` in createDirectoryApp.
(08) Nest POST handlers answer 201 by default: add `@HttpCode(HttpStatus.OK)` for 200. A default parameter value also swallows an explicit `undefined`, so pass `null` for "no token" in test helpers.
(11) Admin page tests mock `**/api/admin/**` with page.route; `sed -i` on macOS needs `-i ''`, so edit CSS with a script or the Edit tool.
