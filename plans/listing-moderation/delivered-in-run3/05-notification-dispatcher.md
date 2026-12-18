# Deliver notification intents through a local capture with retry

Type: task
Status: resolved
Blocked by: 12
Test first: yes
Level: 3
Builder: backend
Reviewer: security
Touches: server/src/notifications/channel.ts, server/src/notifications/local-capture.ts, server/src/notifications/dispatcher.ts, server/src/notifications/messages.ts, server/src/notifications/notifications.module.ts, server/test/notifications.test.ts

Fill the empty `NotificationsModule` so intents already written by the registry are delivered asynchronously (NFR-R2, FR4 to FR6). First add `server/src/notifications/channel.ts` (new) with the `NotificationChannel` interface (`send({ id, to, body }): Promise<void>`). The channel is local only: `LocalCaptureChannel` implements `NotificationChannel` by calling `Registry.capture(...)`, which writes `captured_notifications`; it contains no network code and its name, table and log text say `local-capture`, never WhatsApp delivery. When the `notifyOutage` option function returns true it throws an `Error('provider unavailable')` instead of capturing, simulating a provider outage; `main.ts` never sets it.

`messages.ts` builds the Hebrew body for an intent from its kind and JSON payload (`name`, and `reason` for rejection) using exactly the three texts in `spec.md` § Interfaces, with the reason inserted verbatim and no link. The recipient is the intent's `recipient`, which the registry fills with the submitter (WhatsApp) phone.

`NotificationDispatcher` (an injectable service) has `runDue()` and a timer started in `onModuleInit` every `dispatchIntervalMs` (default 1000; `0` disables the timer), `unref`'d and cleared in `onModuleDestroy`. `runDue()` first asks `Registry.hasUndelivered()`, which does not use the clock, and only then reads `options.now?.() ?? new Date()` once for the pass, so an idle dispatcher never reads the clock (the existing `israel-hours.test.ts` counts clock reads per search). For each due intent it calls the channel; on success `markSent`; on a throw it records `attempts + 1`, a short `last_error` (the error message only, never a phone number or a token) and `next_attempt_at = now + min(30 s * 2^(attempts - 1), 15 min)`; after 10 attempts the status becomes `failed` and it is never retried. Each failed attempt also writes exactly one `console.warn` line in the form `local-capture delivery failed id={outboxId} kind={kind} attempt={n} outcome={retry|failed}: {error message}` (spec.md § Interfaces, Delivery failure log), so an operator sees the failure while the server runs (Story 1.4 and 1.6); the line never contains the recipient or any phone number, the message body, the rejection reason, the business name or a token, only the id, kind, attempt number, outcome and the same short error text stored in `last_error`. A crash after capture but before `markSent` is safe because `captured_notifications.outbox_id` is unique.

The tests in this ticket start the app (or the dispatcher) with `dispatchIntervalMs: 0` and drive delivery by calling `runDue()` on the injected clock themselves, so no real timer races with them; one test, `dispatcher timer starts with the app and stops on close`, starts the app with a short `dispatchIntervalMs` (for example 50) and the injected clock, uses a file database, shows a pending intent is captured without any `runDue()` call, closes the app, reopens the same file with `Registry.open(file)` (the app's own registry is closed by then), creates a listing there so a `submitted` intent is queued, waits three intervals and shows that intent is still `pending` with no `captured_notifications` row.

## Not in this ticket

- A live WhatsApp or any network adapter (a later plan implements `NotificationChannel` for 360dialog or Twilio).
- Writing the intents: the registry already enqueues them when a listing is registered, approved or rejected; this ticket does not change those writers.
- Any admin screen or API that shows intents; tests read the tables directly.

## Done when

- `server/test/notifications.test.ts` (new) passes with tests named `dispatcher captures a submitted intent within 60 seconds on the injected clock`, `dispatcher retries after an outage with backoff and captures exactly once`, `dispatcher marks an intent failed after ten attempts`, `dispatcher logs one line per failed attempt without phone, body, reason or token`, `dispatcher does not read the clock while nothing is undelivered`, `dispatcher timer starts with the app and stops on close`, `a resend after a crash leaves one captured row` and `messages carry the reason verbatim and no link`.
- The outage test shows the intent `pending` with `attempts` 1 and `last_error` set while down, nothing delivered before the backoff passes on the injected clock, and exactly one `captured_notifications` row afterwards.
- The log test makes the outage fail twice for an intent whose payload holds a business name and a rejection reason, spies on `console.warn` and asserts that exactly two lines were written, that each matches the form above with the intent id, kind, attempt number (1, then 2), `outcome=retry` and `provider unavailable`, and that neither line contains the recipient phone, the Hebrew body, the business name, the reason or an admin token; a tenth failure writes `outcome=failed`.
- All existing tests still pass, including the clock-read count in `server/test/israel-hours.test.ts`.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/notifications.test.js
exit 0
prints dispatcher retries after an outage with backoff and captures exactly once
$ node --test server/dist/server/test/notifications.test.js
exit 0
prints dispatcher logs one line per failed attempt without phone, body, reason or token
```

## Reference

- spec.md § Design (failure path), § Decisions (Notifications, Fixed clock), § Interfaces (tables and message texts)
- docs: https://microservices.io/patterns/data/transactional-outbox.html (at-least-once relay, idempotent consumer)
- docs: https://docs.nestjs.com/fundamentals/lifecycle-events (`onModuleInit` runs on `app.init()` or `app.listen()`, `onModuleDestroy` on `app.close()`); `map.md` Decisions, Nest facts, for the local probe
- `server/test/israel-hours.test.ts` (read-only: how the clock-read count is asserted)

## Answer

Built: `server/src/notifications/channel.ts`, `local-capture.ts`, `messages.ts`, `dispatcher.ts`, `notifications.module.ts` (registers `NotificationDispatcher`); test `server/test/notifications.test.ts` (own commit first, failing on `module exists`).

Proof: `node --test server/dist/server/test/notifications.test.js` printed 8 tests, pass 8, fail 0, including the outage test and the log test named in the check block. `node plans/discovery/verify.mjs test` exited 0 and printed `Verified project test` (tests 51, pass 51, fail 0, so `israel-hours.test.ts` still counts one clock read per search). `npm run lint` and `verify.mjs typecheck` were clean.

Decisions: the channel reads `options.now` itself for `captured_at` because `send` takes only `{id, to, body}`; the dispatcher reads the clock once per pass, after `hasUndelivered()`. `LocalCaptureChannel` treats the UNIQUE failure on `captured_notifications.outbox_id` as already captured, so a crash-resend marks the intent sent without a second row (registry.ts is outside Touches). A `running` flag stops overlapping passes; a pass batch is 50 due intents. A timer pass that throws logs one `console.warn` with the error message only.

Shortcuts taken: none.

For later tickets: tests that check pending outbox rows must pass `dispatchIntervalMs: 0`, since the default timer is 1000 ms. `messageFor(kind, payload)` is exported from `messages.ts`.

Handoff: the dispatcher delivers outbox intents to `captured_notifications` with backoff and a 10-attempt cap; ticket 14 can describe `local-capture` and the `captured_notifications` table.
