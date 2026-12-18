# Listing moderation — Spec

## Problem

Baatra is a read-only Hebrew RTL directory over the checked-in fixture `server/data/directory.json`. A business owner cannot register, nobody can review, and nothing can be published, so the directory cannot grow. The product docs (`Docs/bmad/prd.md`, `Docs/Technical Specification.md`, `Docs/bmad/epics.md`) call web registration plus admin moderation the first launch-critical capability.

Owners are on phones, in Hebrew, with no account. Reviewers are a small internal team. Searchers must see only listings a reviewer approved, and the current search, Israel opening hours and both display modes (visual and economic) must keep behaving exactly as they do today.

## Goal and the bar

A business owner registers a listing from a 320px Hebrew RTL form without an account. It stays private (pending) until an authorized admin approves it, which makes it immediately discoverable through the existing public directory, or rejects it with a required reason, which keeps it private. Owners get notification intents for submit, approve and reject. The whole journey runs locally on loopback with synthetic data, no external network call and no live service.

The bar has two commands, both from the repo top:

1. `node plans/discovery/acceptance/run.mjs` keeps printing `FLOW-ACCEPTANCE` with all nine existing criteria passed.
2. `node plans/listing-moderation/acceptance/run.mjs` prints one `FLOW-ACCEPTANCE` line with the nine existing ids and the seventeen new ids below all passed and exits 0. Before the build the nine existing pass and the seventeen new ones fail.

The acceptance runner is written by the tester, outside the product code. The discovery runner deletes and rebuilds `server/dist`, so it must finish before the new runner imports the built app. It must leave `plans/discovery/acceptance/run.mjs` untouched, run it as a subprocess, read its `FLOW-ACCEPTANCE` line without echoing any `FLOW-` line it printed, and fold the nine ids into its own single `FLOW-ACCEPTANCE` and `FLOW-VERIFICATION` lines.

Mapped coverage is not proven behavior. Only a criterion that ran and passed is proven. Traceability below says which requirement is proven by a running test and which is only mapped or deferred.

## Requirements

Each ID below is also an acceptance criterion name in `commands.md`.

Requirement: reg-form-mobile-rtl At 320px width GET /register renders a Hebrew form with dir="rtl" on the html element and on the form, labelled fields for business name, category, city, neighborhood, business phone, WhatsApp phone, opening time, closing time, Erev Shabbat offset and an optional image, a submit button, every interactive element at least 44 by 44 CSS px, a computed base font of at least 16px, no horizontal page overflow even when the root font size is doubled, and no physical left or right property in any stylesheet rule whose selector contains the lm- class prefix.
Requirement: reg-creates-pending Submitting a valid Hebrew form in Chromium shows the Hebrew success message, POST /api/listings answers 201 with {id,status:"pending"}, and GET /api/admin/listings/:id for the returned id answers status pending with the submitted name, category, city, neighborhood, opens, closes and fridayOffsetMinutes (60 when not chosen) and with phone and submitterPhone normalized to E.164.
Requirement: reg-server-validation POST /api/listings with a missing or invalid name, category, city, neighborhood, phone, WhatsApp phone, hours (opening not before closing) or offset answers 400 {error:"invalid_registration",fields} naming each bad field, leaves the admin queue and the notification_outbox row count unchanged (nothing stored, no notification queued), even when the client form is bypassed.
Requirement: reg-image-validation The image is optional; JPEG and PNG files up to 2 MiB are accepted; GIF, WebP, executable or text bytes sent under an image name or content type, and bytes whose signature disagrees with the declared type, answer 415 {error:"unsupported_image"}; 2 MiB plus one byte answers 413 {error:"image_too_large"}; every rejection leaves the admin queue and the notification_outbox row count unchanged and the browser form shows the Hebrew image error.
Requirement: reg-image-privacy The JPEG or PNG returned by GET /api/admin/listings/:id/image (the stored copy) and, once the listing is approved, by GET /api/listings/:id/image carries no EXIF, XMP, comment or text metadata (a synthetic JPEG with GPS EXIF comes back without it), is served with the sniffed Content-Type and X-Content-Type-Options nosniff, and an image is retrievable without admin credentials only after its listing is approved.
Requirement: pending-stays-private While a registered listing is pending or rejected, /api/search for its city, category and name returns neither it nor its phone, GET /api/listings/:id and GET /api/listings/:id/image answer 404 {error:"not_found"}, and no public response contains the WhatsApp phone.
Requirement: admin-auth-gate Every /api/admin/ route answers 401 without an Authorization header and 403 with a bearer token that is not on the configured admin list, returns no listing data in either case, authenticates nobody when no admin is configured, succeeds for a listed token, and the admin token never appears in a response body or server output.
Requirement: admin-queue-detail GET /api/admin/review lists pending listings oldest first by submission time under a fixed clock with name, category, city name, submitted time and image presence, and in Chromium each /admin/review queue row shows the business name, the Hebrew category label (for example `אוכל` for `food`), the city name, the submission time and `יש תמונה` when it has an image, where the submission time is shown as 24-hour `HH:mm` in the Asia/Jerusalem time zone computed from `createdAt` with hours 00 to 23 (so a listing created at 06:00Z in summer shows `09:00`, one created at 06:00Z in winter shows `08:00` and one created at 21:05Z in summer shows `00:05`, never `24:05`), GET /api/admin/listings/:id returns every submitted field and the image bytes, and approved or rejected listings leave the queue.
Requirement: admin-queue-scale With 200 pending synthetic listings that have images, the admin queue API answers in under 3 seconds, measured from sending the request to receiving the full body, and the /admin/review page shows all 200 rows in Chromium in under 3 seconds, measured from the click on `כניסה` (the sign-in that starts the queue request) until the 200th row button is visible.
Requirement: admin-approve-live An admin approving a pending listing gets 200 {id,status:"approved"}, the very next /api/search for its city, category, keyword and openNow filters returns it, it leaves the queue, a second approval answers 409 {error:"not_pending"}, and approval without credentials answers 401.
Requirement: admin-reject-reason Rejecting with no reason or only whitespace answers 400 {error:"reason_required"} and leaves the listing pending; rejecting with a reason answers 200 {id,status:"rejected"}, GET /api/admin/listings/:id then returns the saved reason as rejectionReason, the listing leaves the queue and keeps it out of search and detail; the admin page blocks an empty reason with the Hebrew message.
Requirement: public-detail GET /api/listings/:id for an approved listing, registered or fixture, returns name, category, city name, neighborhood, phone, today's status and hours, the weekly schedule (exactly the days present in the listing's hours map, ordered 7, 1, 2, 3, 4, 5 and never Saturday: five entries for a fixture listing, whose hours cover days 1 to 5, and six for a registered listing), the per-business Erev Shabbat offset and an image URL (null when there is no image); on a fixed Friday the closing time equals sunset minus that offset; when sunset cannot be computed the static hours are still returned; /listing/:id renders it in Chromium without login.
Requirement: search-consistency An approved registered listing appears in /api/search with exactly the existing nine result keys, the same id and phone as its detail, and as a card with a tel: link in the visual mode and a row in the economic mode in Chromium; existing fixture results and their order are unchanged.
Requirement: notify-intents Registering, approving and rejecting each add one notification intent addressed to the WhatsApp phone, captured by the local adapter within 60 seconds of the fixed clock, in Hebrew, with the rejection reason verbatim and no resubmit link, and no intent is addressed to the business phone.
Requirement: notify-outage-retry While the local capture is simulated as down, approval and rejection still succeed and publish, the intent stays pending with its attempts and last_error recorded, the server logs exactly one line per failed attempt in the form given under Interfaces (intent id, kind, attempt number and the error message, never a phone number, message body, rejection reason, business name or token), and once the outage ends and the clock passes the backoff the intent is captured exactly once.
Requirement: persistence-restart After closing the app and creating a new one on the same database file, pending, approved and rejected listings (read with GET /api/admin/listings/:id), their images (GET /api/admin/listings/:id/image) and undelivered intents (the notification_outbox table) are still present and the schema_migrations row count is unchanged, and a spawned node server/dist/server/src/main.js keeps a registration across a process restart and prints neither the WhatsApp phone nor the admin token.
Requirement: journey-browser In Chromium against a real loopback server with a file database and a fixed clock, the owner registers two synthetic businesses at 320px, both are absent from search, the admin signs in at /admin/review, approves one so it appears in both result modes and rejects the other with a reason so it stays absent, the captured intents match, and every browser request and every server socket connection stays on loopback.

## Stories

### Story 1: Register a listing

**As a** business owner, **I want** to register my business from my phone in Hebrew without an account, **so that** community members can find me.

- [ ] reg-form-mobile-rtl
- [ ] reg-creates-pending
- [ ] reg-server-validation
- [ ] reg-image-validation
- [ ] reg-image-privacy

### Story 2: Keep pending listings private

**As a** searcher, **I want** only reviewed listings to appear, **so that** I can trust what I see.

- [ ] pending-stays-private

### Story 3: Review the queue

**As an** admin, **I want** a protected queue of pending listings with full details, **so that** I can review them in order.

- [ ] admin-auth-gate
- [ ] admin-queue-detail
- [ ] admin-queue-scale

### Story 4: Approve or reject

**As an** admin, **I want** to approve a listing so it goes live, or reject it with a reason, **so that** owners get a decision and the directory stays clean.

- [ ] admin-approve-live
- [ ] admin-reject-reason

### Story 5: Public detail and search consistency

**As a** searcher, **I want** an approved listing to show the same facts in search and in its detail page, **so that** I can decide to call.

- [ ] public-detail
- [ ] search-consistency

### Story 6: Notification intents with retry

**As a** business owner, **I want** to hear about submission, approval and rejection even when the messaging provider is down for a while, **so that** I know my listing status.

- [ ] notify-intents
- [ ] notify-outage-retry

### Story 7: Local persistence

**As a** developer running the demo, **I want** registrations to survive a restart, **so that** the demo is real local storage and not memory.

- [ ] persistence-restart

### Story 8: The whole journey

**As a** reviewer of this plan, **I want** one browser journey over the real server and real file storage, **so that** the pieces are proven together.

- [ ] journey-browser

## Scope

In: Epic 1 stories 1.1 (local runtime, RTL and schema parts), 1.2, 1.3 (detail data and page), 1.4 (notification intents, local capture only), 1.5 and 1.6, and the Epic 2 behaviors that decide whether an approved listing is discoverable (FR11 to FR14 on registered listings). Requirements FR1, FR3, FR4, FR5, FR6, FR9, FR10, FR11 to FR14, FR17 to FR20, FR29, FR30, FR31 and NFR-P4, NFR-S1, NFR-S3, NFR-S7, NFR-R2, NFR-A2, NFR-A3, NFR-A4, NFR-I1. Persistence with migrations, image validation and metadata privacy, admin identity, notification intents with asynchronous retry, detail and search consistency, and the reconciliation of the JSON fixture with the new store.

Not in scope, and where it lives instead: FR2 WhatsApp bot, FR7 resubmission and Story 1.7, FR8 owner dashboard (later epics); FR15, FR16, FR21 to FR23 zero-results and event logging (Epic 2 and Story 1.8, a later plan); FR24 to FR28 and FR39 to FR41 SEO, JSON-LD and pre-rendering (a later plan that reuses `GET /api/listings/:id`); FR32 to FR38 AI (Phase 2); payments (NFR-I2); live WhatsApp, Supabase, Docker, hosting and any external call (launch work). NFR-S2, NFR-S4 to NFR-S6, NFR-P1 to NFR-P3, NFR-SC1 to NFR-SC3 and NFR-R1 are not proven here (see Traceability).

## Happy path

1. Owner opens `/register` on a phone → fills the Hebrew form, optionally attaches a JPEG or PNG → sees `העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.`
2. The listing is pending: it is absent from `/api/search`, `/api/listings/:id` is 404 and a `submitted` intent is captured for the WhatsApp phone.
3. Admin opens `/admin/review`, enters the access code, sees the queue oldest first, opens a listing and sees every field and the image.
4. Admin approves → the listing is in the very next search, its detail page works, an `approved` intent is captured.
5. Admin rejects another listing with a reason → it stays private, a `rejected` intent with the reason is captured.
6. If the capture is down, steps 4 and 5 still succeed; the dispatcher retries with backoff until the capture works, once.

## Edge cases

| Trigger | Expected behaviour | Handled in ticket |
|---|---|---|
| Form bypassed, fields missing or invalid | 400 `invalid_registration` with `fields`, nothing stored, no intent | 04 |
| Registration request is not `multipart/form-data` (for example JSON with valid fields), has a second file, or sends a file under another field name | 400 `invalid_registration`, nothing stored, no intent | 04 |
| Image is GIF, WebP, `.exe`, or bytes disagree with declared type | 415 `unsupported_image`, nothing stored | 02, 04 |
| Image is 2 MiB plus one byte | 413 `image_too_large`, nothing stored | 04 |
| JPEG carries GPS EXIF | stored and served without any metadata | 02 |
| Registration database write fails midway | no listing row, no image row, no intent (one transaction) | 03 |
| City not in the current `/api/cities` | 400 `invalid_registration` with `fields.city` | 04 |
| `directory.json` unreadable during registration or detail | 503 `directory_unavailable`, as search does today | 04, 06 |
| Pending or rejected id, or unknown id, on detail or image | identical 404 `not_found` | 06 |
| No `Authorization` header on an admin route | 401 `unauthorized` with `WWW-Authenticate: Bearer` | 07 |
| Unknown or malformed bearer token | 403 `forbidden` | 07 |
| `BAATRA_ADMINS` unset | every admin route denies; no default credential | 07 |
| `BAATRA_ADMINS` malformed | the server process exits with code 1 before listening (Nest ends the process on a provider error) and its output never prints a secret | 07 |
| Approve or reject a listing that is not pending | 409 `not_pending`, nothing changes, no second intent | 08 |
| Reject with empty or whitespace reason | 400 `reason_required`, listing stays pending | 08 |
| Two admins act on one listing at once | one wins; the other gets 409 (write transaction) | 03, 08 |
| Capture channel down at approval | approval commits; intent retried later | 03, 05 |
| Crash between capture and marking sent | resend is harmless: one captured row per intent | 05 |
| Intent still failing after 10 attempts | status `failed`, kept for inspection, no more retries | 05 |
| A delivery attempt fails | `attempts` and `last_error` are stored and one server log line is written for that attempt, with no phone, body, reason or token | 05 |
| Friday sunset cannot be computed | detail shows static hours, no error | 06 |
| Registered city later removed from `directory.json` | listing is not searchable; detail answers 404 | 06 |
| App restarted on the same database file | all rows and images persist; migrations do not repeat | 03, 12 |
| `DIRECTORY_DB_FILE` unset | in-memory store, one stderr warning, nothing written to disk | 12 |
| `/register`, `/admin/review`, `/listing/:id` opened directly or reloaded | the HTML shell; `/api/...` unknowns still return JSON 404 | 13 |
| Search is served while the dispatcher is idle | the injected clock is read exactly once per search | 05, 06, 12 |

## Design

```
owner phone (320px RTL)             admin browser
  │ POST /api/listings                │ Bearer <token>
  │ (multipart)                       ▼
  ▼                               [AdminController]
[RegistrationController]            guard: sha256 + timing-safe
  validate (shared/moderation)      queue, detail, image
  sniff + strip image               approve / reject {reason}
  │                                   │
  ▼                                   ▼
[Registry: node:sqlite file or :memory:]   one write tx per action
  listings, listing_images, notification_outbox, schema_migrations
  │ approved rows                    │ outbox rows
  ▼                                  ▼
[DirectoryService.search]       [NotificationDispatcher]
[GET /api/listings/:id]           poll + backoff, send(intent)
  ▲ fixture rows (read-only)        ▼
[directory.json: cities,        [LocalCaptureChannel]
 legacy listings]                 ──► captured_notifications
                                  outage ──► throw ──► retry later
```

Failure path: capture down → `send` throws → `attempts+1`, `last_error`, `next_attempt_at = now + min(30s·2^(attempts-1), 15 min)`; the listing change was already committed in the same transaction as the intent.

### Decisions

Grouping: tickets Standalone slices with disjoint files: the store (03) and the wiring (12), the feature routes (04 to 08), the page shell (13), the web pages (09 to 11), the runbook (14) and one acceptance ticket (15) that only runs the bar; the stories above group acceptance criteria, not tickets, so no ticket carries `Story:` and no story review depth line is needed. Reviews come from each ticket's Level, and Level 3 covers every upload, admin, persistence and notification ticket.

- **Storage substitute (user approves)** — options: (A) `node:sqlite` file database; (B) local PostgreSQL via `pg_ctl` with a new `pg` driver; (C) write approvals into `directory.json`; (D) Docker or Supabase local. Chosen: A. Why: it needs no dependency, no daemon and no network, so `package-lock.json` stays untouched and `verify.mjs` never runs `npm ci`; Node 24 ships it without a flag and the docs mark it Stability 1.2 release candidate (docs: https://nodejs.org/docs/latest-v24.x/api/sqlite.html), Postgres has no driver in the repo, Docker's daemon is down and the Supabase CLI is absent, and JSON has no atomic multi-writer or migration story. Rejected: B, C, D. The SQL uses plain tables with the column names of Epic 1 Story 1.1 (`business_name`, `hours_open`, `hours_close`, `erev_shabbat_offset_minutes`, `status`, `rejection_reason`, `submitter_phone`, `created_at`, `updated_at`) so a later Supabase port keeps the schema. The API is isolated in one `Registry` class because the module is a release candidate.
- **Reconciling the JSON directory** — options: import the fixture into SQLite, or keep it as a read-only seed and union approved rows at read time. Chosen: keep `directory.json` as the only source of cities and of the legacy listings, add approved registry rows after them. Why: the nine existing criteria and `server/test` pin per-request JSON reads, atomic replacement and the nine-key result shape; an import would be a `convert` ticket that risks all of them. Ordering is fixture order, then approval time.
- **Default storage** — `DIRECTORY_DB_FILE` unset means an in-memory database with one stderr warning. Why: the existing tests and the discovery acceptance start the server with no database setting; a default file next to the fixture would leak approved listings between runs and into `search` results. Persistence is proven with `DIRECTORY_DB_FILE` set.
- **Admin identity (user approves)** — options: (A) env allowlist of SHA-256 token digests sent as a bearer token; (B) signed cookie session; (C) OTP or Google as in Technical Specification 2D. Chosen: A: `BAATRA_ADMINS=id:sha256hex[,id:sha256hex]`, compared with `crypto.timingSafeEqual` on equal-length digests (a length mismatch throws `ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH`, verified on Node 24.24.0). No document defines the admin mechanism: the epics only say "authorized admin list (server-side env var)" and Technical Specification 2D describes owner login. B adds cookie parsing and CSRF defence, C needs external services. 401 means no credential, 403 means a credential that is not an admin. `/admin/review` itself is a public HTML shell that holds no data; Story 1.5's "401/403 on `/admin/review`" is enforced on the data routes, because a browser navigation cannot carry a bearer header.
- **Image storage and privacy** — options: Nest `FileTypeValidator`, or our own signature check; BLOB in the database, or files on disk. Chosen: own check and a metadata stripper, BLOB in a separate `listing_images` table. Why: `FileTypeValidator` reads only the leading bytes and trusts the client MIME unless overridden (docs: https://docs.nestjs.com/techniques/file-upload) and cannot strip EXIF; a BLOB commits with the listing in one transaction, so there are no orphan files; the queue query never selects the blob. Uploads use `FileInterceptor` with `limits.fileSize` (Nest answers 413 when exceeded, same doc) and a local file interface, so `@types/multer` is not added. Known debt: no thumbnailing (needs an image library), so NFR-P3's 300 KB served size is not met.
- **Notifications** — transactional outbox written in the same transaction as the state change, polled by a dispatcher, delivered by `LocalCaptureChannel` (docs: https://microservices.io/patterns/data/transactional-outbox.html, which also says delivery is at-least-once so the consumer must be idempotent; `captured_notifications.outbox_id` is unique). The local adapter is never a verified live WhatsApp service. The outage seam is a constructor-style option `notifyOutage` on `createDirectoryApp`, like the existing `now` and `sunset` seams; `main.ts` never sets it. The dispatcher reads the clock only when an undelivered intent exists, because `israel-hours.test.ts` counts clock reads per search. Story 1.4 and 1.6 ask that a failed send is logged server-side: chosen, one `console.warn` line per failed attempt (rejected alternative: treating the `last_error` column as the log, which no operator sees while the server runs); the line carries no phone, body, reason, business name or token. Tests of tickets 04, 06, 07 and 08 (and the registry-row tests of ticket 12) start the app with `dispatchIntervalMs: 0` (no timer) unless they test delivery, so the dispatcher can land before or after them without turning pending outbox rows into sent ones or reading the clock; only ticket 05's tests (which call `runDue()` themselves) and the acceptance harness run the dispatcher.
- **Fixed clock** — tests call `createDirectoryApp({ now, ... })` in process on loopback, listening on port 0, with a real file database, a real Chromium and a mutable clock. There is no production clock switch (the discovery spec forbids one). The spawned `main.js` check runs with the real clock and asserts only persistence and log hygiene.
- **Detail page** — options: server-rendered page with head tags (Story 1.3) or a JSON endpoint plus the SPA. Chosen: JSON `GET /api/listings/:id` and a client-rendered `/listing/:id`. Why: the PRD architecture is an SPA, and SSR, Open Graph and JSON-LD are FR24 to FR28 and FR39 to FR41, out of scope; the endpoint is what that later plan will reuse. Search result cards get no link to the detail page, because existing results markup must not change; `/listing/:id` is reached by URL (an open question for the user, listed in `map.md`).
- **Hours model** — Epic 1.1 stores one `hours_open` and `hours_close`; the fixture stores a weekday map. Chosen: store one daily interval and materialise it for Sunday to Friday (ISO days 7, 1 to 5), Saturday closed; Friday closing stays `min(closes, sunset - offset)` through the existing `hoursForSearch`. Per-day hours are an owner-dashboard concern (FR8).
- **Cities and phones** — the form selects from `GET /api/cities` and stores the city id (new cities are a data operation, NFR-SC3), instead of the free text the epics imply. Phones accept `+` and 7 to 15 digits (the existing client rule) or an Israeli local number, which is `0` plus 8 digits (landline: one-digit area code and seven digits) or `0` plus 9 digits (mobile `05N` or VoIP `07N` and seven digits), stored as E.164 (`+972` and the digits without the `0`; docs: https://en.wikipedia.org/wiki/Telephone_numbers_in_Israel). The exact boundaries are under Field rules. The WhatsApp phone is a separate required field and is never in a public response. The second phone is a user decision (map.md Open questions): the PRD Journey and Story 1.2 list one phone, Story 1.1 and Story 1.4 name `submitter_phone`; the alternative is one phone that is also the recipient.
- **Rejection message without a resubmit link** — Story 1.4 asks for a link, FR6 does not, and FR7 and Story 1.7 are out of scope. The rejected state is terminal in this slice and the message contains the reason only.
- **Routing without a router** — `web/src/main.tsx` chooses a page from `location.pathname` and loads it with `import.meta.glob('./pages/*.tsx')`, so the discovery bundle does not grow and a new page is a new file with no shared edit (Vite globs are lazy and split per file: docs https://vite.dev/guide/features#glob-import, proven locally in `map.md`). The server (ticket 13, so web tickets never touch `server/`) answers the three shell paths with `index.html` and keeps JSON 404 for unknown `/api/` paths.
- **Server wiring refactor** — ticket 12 (after the store in ticket 03) moves `DirectoryService` into a global `CoreModule` with the registry and options, and creates empty `RegistrationModule`, `PublicListingsModule`, `AdminModule` and `NotificationsModule` shells. Why: `app.module.ts` and `main.ts` get one owner (12) instead of every later server ticket editing them, which keeps each later ticket's `Touches:` narrow and removes edit conflicts; it does not make the Level 3 server tickets parallel (see Lanes). Proof is the existing nine criteria and server tests staying green.
- **No new dependency** — `package.json` and `package-lock.json` stay unchanged. Multipart parsing comes from `@nestjs/platform-express` (multer is already installed), SHA-256 and `timingSafeEqual` from `node:crypto`, CRC from `node:zlib`.
- **Mode** — `feature` as briefed. Admin authorization, uploads and persistence are careful-class, so those tickets are Level 3, `Sensitive:` lists `server/src/moderation/`, `server/src/listings/`, `server/src/notifications/` (retry limit and owner phones in the outbox), the admin web files and the existing server files that become trust boundaries (`directory.service.ts` is the public/private search boundary, `main.ts` reads `BAATRA_ADMINS`, `app.module.ts` wires the guards, `directory-app.ts` serves the shell and routes; every ticket that touches them is already Level 3), and the conductor's mode-fit may still raise the whole run to `careful`.
- **Acceptance wiring** — no ticket carries an `Acceptance:` line: the runner is one custom harness, and every story needs server and web tickets together. The conductor runs the suite once all tickets resolve. Tickets keep their own tests. The last ticket (15) has no `Touches:`; it only runs the existing verifiers and discovery acceptance and records the handoff, and the proven-versus-mapped table lives in Traceability below, not in a ticket Answer.
- **Lanes** — `Lanes: auto`. Checked with `FLOW_DIR=.feature-flow/state/draft python3 scripts/flow-status.py listing-moderation --width` on this draft (15 tickets): it printed `up to 2 tickets can build at once` and `4 ready, 1 compatible, 1 starting: 01`. Ready now: 01, 02, 03 and 13. Compatible at the start: 1, so only 01 starts, because it changes `shared/`, which is on `Shared:` and so is built alone; the printed first conflicts are 02, 03 and 13 waiting for 01 for that reason. After 01 resolves, 02, 03 and 13 are ready together: all three are Level 3 tickets under `server/` (13 is a new unauthenticated path handler, so it is Level 3), and the lane policy keeps Level 3 work in one top-level folder serial, so one of them builds at a time. The later server tickets stay serial for the same reason (the printed conflicts `05 waits for 04`, `06 waits for 04` and `07 waits for 04`: level 3 shares the folder `server/`); that is deliberate, because those tickets carry the upload, persistence, notification and admin authorization risk and keep their full reviews. More width comes from the web tickets, which touch only `web/`: 09 runs beside the later server tickets, and 10 and 11 follow their blockers. The widest wave is 2 tickets. No review was removed to widen it, and no footprint was narrowed.

- **One round of 15 tickets** — more than about 12 normally means rounds, but this stays one round: the bar is one vertical journey (register, queue, decide, publish, notify) that is only proven when every slice exists, a second round could not be accepted on its own, and the plan review's fixes added the shell, wiring and runbook tickets (each small, one area, and none can be folded without breaking rules 1 and 1a).
- **Web blockers** — tickets 09 to 11 wait for their server API tickets although their own tests intercept the API, because frontend work follows a stable API shape (plan guide ticket rule 7). Dropping those blockers would let 09 start earlier but could build against a contract that the server then changes.
- **Queue thumbnails** — Story 1.5 and PRD Journey 5 ask for an image thumbnail in the queue. Chosen: a "has image" marker per row and the full image on opening a listing. Why: a thumbnail per row is an authenticated fetch of an unscaled image up to 2 MiB, 200 rows at a time, which works against NFR-P4, and no image library exists to shrink them. Rejected: lazy thumbnails over the bearer header (still up to 400 MB for a full queue).

Dropped on purpose, so the user can overrule: image thumbnails and re-encoding, queue thumbnails, owner text-size setting (NFR-A2 is met by rem units and a 16px base, with browser font scaling), per-day hours, rate limiting and CAPTCHA on the public form and the admin token, an admin notifications screen or API, session cookies, SSR and JSON-LD, a link from search cards to the detail page, Postgres or Supabase adapters, an admin edit action, owner status lookup.

## Interfaces

Local setting names (documented in the README by ticket 14):

- `DIRECTORY_DB_FILE` absolute path of the SQLite file; unset means `:memory:`.
- `BAATRA_ADMINS` comma-separated `id:sha256hex` pairs; the hex is the lowercase SHA-256 of the UTF-8 token.
- Existing `DIRECTORY_FILE`, `PORT` keep their meaning.

`createDirectoryApp(options)` from `server/dist/server/src/directory-app.js` keeps its signature. `DirectoryOptions` gains optional fields: `dbFile?: string`, `admins?: string`, `notifyOutage?: () => boolean` (true makes the local capture throw as a provider outage), `dispatchIntervalMs?: number` (default 1000, `0` turns the timer off). Existing `directoryFile`, `now`, `sunset` are unchanged. `main.ts` fills `dbFile` and `admins` from the environment.

HTTP (all JSON, `Cache-Control: no-store`, errors as `{error}`):

| Route | Success | Errors |
|---|---|---|
| `GET /api/cities`, `GET /api/search` | unchanged | unchanged |
| `POST /api/listings` multipart: `name, category, city, neighborhood, phone, submitterPhone, opens, closes, fridayOffsetMinutes?, image?` | 201 `{id, status:"pending"}` | 400 `invalid_registration` with `fields: {<name>: "required"|"invalid"}`; 413 `image_too_large`; 415 `unsupported_image`; 503 `directory_unavailable` |
| `GET /api/listings/:id` | 200 `ListingDetail` | 404 `not_found`; 503 `directory_unavailable` |
| `GET /api/listings/:id/image` | image bytes, `Content-Type` from the sniffed type, `X-Content-Type-Options: nosniff` | 404 `not_found` |
| `GET /api/admin/review` | 200 `{items: AdminQueueItem[]}` | 401 `unauthorized`; 403 `forbidden` |
| `GET /api/admin/listings/:id` | 200 `AdminListing` for a listing in any status (pending, approved or rejected) | 401, 403, 404 `not_found` |
| `GET /api/admin/listings/:id/image` | image bytes as above, for a listing in any status | 401, 403, 404 |
| `POST /api/admin/listings/:id/approve` | 200 `{id, status:"approved"}` | 401, 403, 404, 409 `not_pending` |
| `POST /api/admin/listings/:id/reject` JSON `{reason}` | 200 `{id, status:"rejected"}` | 400 `reason_required`, 401, 403, 404, 409 `not_pending` |
| `GET /register`, `/admin`, `/admin/review`, `/listing/:id` | the HTML shell | |

Field rules: `name` 1 to 100 characters, `neighborhood` 1 to 60, no control characters, trimmed; `category` one of the existing five; `city` an id from `/api/cities`; `phone` and `submitterPhone`: spaces, hyphens and parentheses are removed first, then either `+` and 7 to 15 digits (kept as is) or an Israeli local number, `0` plus 8 digits or `0` plus 9 digits, converted to `+972` and the digits without the `0`. Boundary cases: valid `0501234567` becomes `+972501234567`, valid `021234567` becomes `+97221234567`, valid `+1234567` (7 digits) and `+123456789012345` (15 digits); invalid `02123456` (0 plus 7), `05012345678` (0 plus 10), `+123456` (6 digits), `+1234567890123456` (16 digits), `1234567` (no `+` or `0`) and any letter; `opens` and `closes` `HH:mm` with `opens < closes`; `fridayOffsetMinutes` 40, 60 or 90, default 60; `reason` trimmed 1 to 500 characters. The listing id is `reg-` plus 16 lowercase hex characters from `crypto.randomBytes(8)`; ids not matching that shape or a fixture id are 404 on registry reads. Image: at most 2 MiB (2097152 bytes); the form field is `image`, one file only.

Types in `shared/moderation.ts`: `RegistrationFields`, `RegistrationFieldErrors`, `ModerationStatus`, `ListingDetail` (`id, name, category, cityName, neighborhood, phone, status, hours, schedule: {day, opens, closes}[], fridayOffsetMinutes, imageUrl: string | null`; `status` and `hours` are today's values exactly as in `SearchResult`; `schedule` lists exactly the ISO days present in the hours map, ordered 7, 1, 2, 3, 4, 5: days 1 to 5 for fixture listings, 7 and 1 to 5 for registered ones), `AdminQueueItem` (`id, name, category, cityName, createdAt, hasImage`), `AdminListing` (queue fields plus `city, neighborhood, phone, submitterPhone, opens, closes, fridayOffsetMinutes, status, rejectionReason, updatedAt, imageUrl`), the constants `MAX_IMAGE_BYTES`, `OFFSETS`, and the pure `validateRegistration(input)` used by the server and the form.

Listings and their images have no SQL contract for tests: tests observe them through `GET /api/admin/listings/:id` and `GET /api/admin/listings/:id/image`, which answer for a listing in any status, and through the public routes. Stored tables the tests may read from the database file with `node:sqlite` in read-only mode: `notification_outbox(id, kind 'submitted'|'approved'|'rejected', listing_id, recipient, payload, status 'pending'|'sent'|'failed', attempts, next_attempt_at, last_error, created_at, sent_at)`, `captured_notifications(id, outbox_id UNIQUE, channel 'local-capture', recipient, body, captured_at)`, `schema_migrations(version, applied_at)`. All times are ISO 8601 UTC strings from `options.now()`. Captured body texts (the reason and the name are interpolated verbatim): `קיבלנו את הרישום של "{name}". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.`, `הרישום של "{name}" אושר והעסק מופיע עכשיו בבאתרא.`, `הרישום של "{name}" לא אושר. סיבה: {reason}`.

Delivery failure log (server output, one `console.warn` call per failed attempt, written by the dispatcher): `local-capture delivery failed id={outboxId} kind={kind} attempt={n} outcome={retry|failed}: {error message}`, where `n` is the attempt number after the failure, `outcome` is `failed` on the tenth attempt and `retry` before it, and the error message is the same short text stored in `last_error` (`provider unavailable` for the simulated outage). The line never contains the recipient or any phone number, the message body, the rejection reason, the business name or a token.

Registry contract (server internal, `server/src/moderation/registry.ts`; tickets 04 to 08 depend on exactly these shapes and only 03 may edit the file):

- `Registry.open(file: string): Registry` (a path or `':memory:'`), `close()`.
- `create(input: NewListing, image: { type: 'image/jpeg' | 'image/png', bytes: Buffer } | null, now: Date): string` returns the new id. `NewListing = { name, category, city, neighborhood, phone, submitterPhone, opens, closes, fridayOffsetMinutes }` with already normalized values.
- `StoredListing = { id, name, category, city, neighborhood, phone, submitterPhone, opens, closes, fridayOffsetMinutes: 40|60|90, status: 'pending'|'approved'|'rejected', rejectionReason: string | null, reviewedBy: string | null, reviewedAt: string | null, createdAt, updatedAt, hasImage: boolean }`. `get(id): StoredListing | undefined`, `pending(): StoredListing[]` ordered by `createdAt` then `id`, `approved(): StoredListing[]` ordered by `reviewedAt` then `id`. None of them reads image bytes: `hasImage` comes from an `EXISTS` subquery, so a 200 row queue is one query.
- `image(id): { type, bytes } | undefined`.
- `approve(id, adminId, now)` and `reject(id, reason, adminId, now)` return `'ok' | 'not_found' | 'not_pending'`; each writes the status, `reviewed_by`, `reviewed_at`, `updated_at` (and the reason) and one outbox row in one `BEGIN IMMEDIATE` transaction.
- Outbox: every intent is written with `status 'pending'`, `attempts 0`, `next_attempt_at` equal to its `created_at` (the `now` of the action), `recipient` equal to the listing's `submitter_phone` at that moment, and `payload` the JSON text `{"name": <business name>}` plus `"reason"` for `rejected` only. `due(now, limit): OutboxIntent[]` returns pending rows with `next_attempt_at <= now` in `id` order as `{ id, kind, listingId, recipient, payload: { name: string, reason?: string }, attempts, createdAt }`. `hasUndelivered(): boolean` never reads the clock. `markSent(id, now)`, `markFailed(id, error, now, nextAttemptAt, giveUp)` (increments `attempts`, stores `last_error`, sets `status 'failed'` when `giveUp`), `capture(outboxId, recipient, body, now)`.
- Dependency injection: `CoreModule` (`@Global()`) exports the string token `'DIRECTORY_OPTIONS'` (the `DirectoryOptions` value), the class tokens `Registry` and `DirectoryService`, exported with those names from `core.module.ts`, `registry.ts` and `directory.service.ts`.

Hebrew strings the browser tests rely on (accessible names unless noted):

- `/register`: heading `רישום עסק`; form named `רישום עסק`; fields `שם העסק`, `קטגוריה`, `עיר`, `שכונה`, `טלפון העסק`, `טלפון לעדכונים בוואטסאפ`, `שעת פתיחה`, `שעת סגירה`, `סגירה בערב שבת` (options `40 דקות לפני השקיעה`, `60 דקות לפני השקיעה` selected by default, `90 דקות לפני השקיעה`), `תמונה (אופציונלי)`; button `שליחה לבדיקה`. Category options use the existing labels (`אוכל`, `אופנה`, `מקצוע`, `בית`, `חינוך`) with the category ids as values, city options are the `/api/cities` names with the ids as values and a first empty option `בחירת עיר`.
- Messages (role `status` or `alert`): success `העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.`; field errors `יש למלא שדה זה` and `הערך אינו תקין`; image type `אפשר להעלות רק תמונות JPEG או PNG`; image size `התמונה גדולה מדי. הגודל המרבי הוא 2MB`; other failure `לא הצלחנו לשלוח את הרישום. נסו שוב`.
- `/listing/:id`: heading with the business name, link `חיוג` with `tel:` href, hours in `bdi dir="ltr"` as `08:00–22:00`, a table named `שעות פעילות`, text `סגירה בערב שבת {n} דקות לפני השקיעה`, an image named `תמונת העסק` when present; not found `העסק לא נמצא`. The page root has `dir="rtl"`.
- `/admin/review`: password field `קוד גישה`, button `כניסה`; heading `ממתינים לאישור`; one button per queue row whose name starts with the business name and also contains the Hebrew category label (`אוכל`, `אופנה`, `מקצוע`, `בית` or `חינוך`, from the existing `categoryLabels`), the city name and the submission time as 24-hour `HH:mm` in the Asia/Jerusalem time zone computed from `createdAt` (06:00Z in summer shows `09:00`, in winter `08:00`); empty state `אין רישומים ממתינים`; detail with image `תמונת העסק`, buttons `אישור` and `דחייה`, textarea `סיבת הדחייה`; messages `יש להזין סיבת דחייה`, `הרישום אושר`, `הרישום נדחה`, `יש להזין קוד גישה` (401), `אין הרשאה` (403); a queue row for a listing with an image also contains the text `יש תמונה`. The page root has `dir="rtl"`.
- All CSS classes introduced by the new pages start with `lm-` and use logical properties only.

## Migration and compatibility

No existing data is converted. `directory.json`, the nine result keys, the Israel hours rules and both display modes stay as they are; the new store only adds rows after the fixture rows. `DirectoryOptions` gains optional fields only, so every existing caller compiles. No dependency, lockfile or `package.json` change. Schema migrations are an ordered list applied inside one transaction each and recorded in `schema_migrations`; reopening applies nothing twice.

## Risks

- `node:sqlite` is a release candidate — isolated behind `Registry`; `engines` pins Node 24; the Postgres port reuses the table and column names.
- Public registration has no rate limit or CAPTCHA, and the admin token has no throttle — documented debt for launch; tokens must be at least 32 random characters (README, ticket 14).
- Images are stored unscaled up to 2 MiB — the queue API never reads blobs and the queue shows a marker, not thumbnails; real thumbnailing needs an image dependency.
- A hostile upload can still be a valid JPEG or PNG with a hostile payload in image data — the response is `nosniff`, the type is sniffed not declared, SVG and anything else is rejected.
- A reviewer could mistake the local capture for WhatsApp delivery — the adapter, the table and the README say `local-capture` and the plan states it is never a verified live service.
- The old Vite cache race on cold full suites — new web tests use a per-test `cacheDir` like `web/test/results.test.mjs`.

## Traceability

Nothing is proven until its criterion has run green. "Proved when green" means a named acceptance criterion exercises the requirement end to end in a browser or over HTTP. "Mapped only" means the requirement is recorded or covered by lower-level tests. "Deferred" means it is outside this slice.

| Requirement | Criterion | Ticket | Coverage |
|---|---|---|---|
| FR1 web registration without account | reg-form-mobile-rtl, reg-creates-pending | 04, 07, 09 | proved when green |
| FR3 one image, NFR-S7 JPEG/PNG server-side | reg-image-validation, reg-image-privacy | 02, 04, 06, 07, 08, 09 | proved when green |
| FR4 submission confirmation | notify-intents | 03, 04, 05 | proved when green as a local captured intent; live WhatsApp is deferred |
| FR5 approval notification, FR6 rejection with reason | notify-intents | 05, 08 | proved when green as local intents; live WhatsApp is deferred |
| FR9 listing fields, FR13 full details | public-detail | 06, 10 | proved when green |
| FR10 Erev Shabbat closing time, FR31 per-business offset | reg-creates-pending, public-detail | 04, 06 | proved when green under a fixed Friday |
| FR11 city and category search, FR12 open now, FR14 one tap call | search-consistency | 06 | proved when green for registered listings; existing nine stay green |
| FR17 queue by submission date, FR18 detail with image | admin-queue-detail | 07, 11 | proved when green |
| FR19 approve is immediately live | admin-approve-live | 08 | proved when green |
| FR20 reject with reason | admin-reject-reason, notify-intents | 08, 11 | proved when green |
| FR29 and NFR-I1 server-side only calls | journey-browser | all | proved when green for the local run; no outbound adapter exists |
| FR30 Hebrew RTL at component level, NFR-A4 logical properties | reg-form-mobile-rtl | 09 | proved when green for `/register`; for `/listing/:id` and `/admin/review` mapped only (the `is RTL at 320px with 44px ...` tests of tickets 10 and 11), because no acceptance criterion checks `dir=rtl`, 44px or logical properties on those pages |
| NFR-A2 text size, NFR-A3 44px targets | reg-form-mobile-rtl | 09 | proved when green for the register form only; the 44px targets of `/listing/:id` and `/admin/review` are mapped only (tickets 10 and 11 tests; journey-browser does not measure them); an in-app text size control is deferred |
| NFR-P4 queue of 200 in under 3 s | admin-queue-scale | 07, 11 | proved when green locally with small synthetic images |
| NFR-S1 admin only | admin-auth-gate | 07 | proved when green for the env allowlist mechanism |
| NFR-S3 public pages need no login | pending-stays-private, public-detail, search-consistency | 06 | proved when green |
| NFR-R2 failure does not block approval; Story 1.4 and 1.6 failure logged | notify-outage-retry | 03, 05, 08 | proved when green with the local adapter, including one log line per failed attempt with no phone, body or token |
| Persistence and migrations | persistence-restart | 03, 07, 12 | proved when green |
| NFR-P3 Supabase Storage, 300 KB served | none | none | deferred (not met) |
| NFR-S2, NFR-S4 to S6, NFR-SC, NFR-R1, NFR-P1, NFR-P2 | none | none | mapped only; launch work |

Conflicts between the documents, and what this plan does about each:

1. FR4 says confirm "immediately", Story 1.4 says within 60 seconds — plan: dispatcher interval 1 second, tested at 60 seconds.
2. The epics cover FR11 to FR14 in Epic 2 while Stories 1.3 and 1.6 need detail and search — plan: only the registered-listing parts are built.
3. Story 1.4 puts a resubmit link in the rejection message but FR6 does not and FR7 is out — plan: no link.
4. Technical Specification section 3 says the bot has "no web interface, no file upload" while FR1 and FR3 make the web form primary — plan: follow the PRD and epics.
5. The admin mechanism is undefined (NFR-S1, Story 1.5 env list, Technical Specification 2D is owner login) — plan: env allowlist of token digests.
6. Epics store one open and close time and a free-text city; the fixture stores a weekday map and a city slug that must exist — plan: Hours model and Cities decisions.
7. Fixture phones must match `+1555010xxxx`, real registrations will not — plan: the new validator for registrations; the fixture validator is untouched.
8. Story 1.3 wants server rendering with head tags while the PRD stack is an SPA and SEO is out of scope — plan: client-rendered detail.
9. Story 1.2 requires an image, FR3 says "can submit", Story 1.3 says "if exists" — plan: the image is optional.
10. NFR-P3 and Stories 1.2 and 1.4 assume Supabase Storage and tables — plan: local substitute, listed as the dependency for the rest.
11. FR21 is Epic 1 in the coverage map but is not in this brief — plan: out of scope.
12. Story 1.5 and Journey 5 want an image thumbnail in the queue, NFR-P4 wants 200 rows in 3 seconds — plan: image marker in the queue, full image on opening; the other Story 1.5 queue fields (business name, category label, city, submission time) are all shown.
13. NFR-P3 and Story 1.2 say the image is at most "2MB", which is 2,000,000 or 2,097,152 bytes depending on the reader — plan: read it as 2 MiB, so the limit is 2097152 bytes everywhere (server, tests and the Hebrew message, which keeps the PRD's "2MB" wording); 2097153 bytes is rejected.

Dependencies for the rest: Supabase tables and storage adapter, a real WhatsApp channel behind `NotificationChannel`, resubmission (FR7), owner dashboard (FR8), SEO and pre-rendering, image thumbnailing, rate limiting, and a link from result cards to the detail page.

## UI

### /register at 320px

```
┌──────────────────────────────────────┐
│ באתרא                                │
├──────────────────────────────────────┤
│ רישום עסק                            │
│                                      │
│ שם העסק                              │
│ [______________________________]     │
│ קטגוריה                              │
│ [ אוכל                       ▼ ]     │
│ עיר                                  │
│ [ בחירת עיר                  ▼ ]     │
│ שכונה                                │
│ [______________________________]     │
│ טלפון העסק                           │
│ [______________________________]     │
│ טלפון לעדכונים בוואטסאפ              │
│ [______________________________]     │
│ שעת פתיחה          שעת סגירה         │
│ [ 08:00 ]          [ 22:00 ]         │
│ סגירה בערב שבת                       │
│ [ 60 דקות לפני השקיעה        ▼ ]     │
│ תמונה (אופציונלי)                    │
│ [ בחירת קובץ ]                       │
│ [        שליחה לבדיקה         ]      │
└──────────────────────────────────────┘
```

### /admin/review — queue and detail

```
┌──────────────────────────────────────┐
│ ממתינים לאישור                       │
│ ┌──────────────────────────────────┐ │
│ │ מאפיית דוגמה · אוכל · בני ברק · 09:00 │ │
│ │ סטודיו לדוגמה · מקצוע · ירושלים · 09:05 │ │
│ └──────────────────────────────────┘ │
│ מאפיית דוגמה                         │
│ [תמונת העסק]  שכונה: מרכז            │
│ טלפון העסק: +972501230001            │
│ סיבת הדחייה [____________________]   │
│ [ אישור ]                [ דחייה ]   │
└──────────────────────────────────────┘
```

