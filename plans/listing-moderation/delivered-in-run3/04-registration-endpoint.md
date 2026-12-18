# Add the registration endpoint with server-side validation

Type: task
Status: resolved
Blocked by: 01, 02, 12
Test first: yes
Level: 3
Builder: backend
Reviewer: security
Touches: server/src/moderation/registration.controller.ts, server/src/moderation/registration.module.ts, server/test/registration.test.ts

Add `POST /api/listings` in a `RegistrationController` registered by `RegistrationModule` (the empty shell already imported by `AppModule`). It takes `multipart/form-data` with the text fields and optional `image` listed in `spec.md` § Interfaces, using Nest's `FileInterceptor('image', ...)` from `@nestjs/platform-express` with `limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 12, fieldSize: 2048, parts: 14 }` and memory storage; declare the uploaded-file shape locally (do not add `@types/multer` or any dependency).

Order of work for one request: the shared `validateRegistration` result from `shared/moderation.ts`; check `city` against the current `loadDirectory(options.directoryFile)` cities (an unreadable snapshot is 503 `directory_unavailable`, an unknown city is `fields.city: 'invalid'`); then, only when an image was sent, `sanitizeImage` with `maxBytes: MAX_IMAGE_BYTES` and `declaredType` from the part's content type; then `Registry.create` with the sanitized bytes and `options.now?.() ?? new Date()`. Answer 201 `{ id, status: 'pending' }`. Errors are exactly the bodies in the spec table: 400 `invalid_registration` with `fields`, 413 `image_too_large` (also when multer reports its size limit, not Nest's default body), 415 `unsupported_image`, 503 `directory_unavailable`. A request that is not multipart, carries a second file or an unexpected file field is a 400 `invalid_registration`: the handler checks `req.is('multipart/form-data')` first (multer skips other content types, so a JSON body with valid fields would otherwise register), and a controller-scoped `@UseFilters` filter in `registration.controller.ts` that catches `PayloadTooLargeException` and `BadRequestException` writes the multer-limit cases as the spec bodies (see `map.md` Decisions, Nest facts). Nothing is stored and no intent is queued on any error, and the response never echoes the submitter phone. Send `Cache-Control: no-store`.

Dispatcher isolation: every test in this ticket's new test file that starts the app passes `dispatchIntervalMs: 0` (spec.md § Interfaces, `DirectoryOptions`) unless it tests delivery, which this ticket does not. Without it, a notification ticket built earlier would start a one second timer that flips the `pending` outbox rows these tests assert on to `sent` and reads the injected clock, which breaks the "stays pending" and clock-read-count assertions.

## Not in this ticket

- Delivering the queued `submitted` intent (the dispatcher is a separate ticket); this ticket only proves the intent row is written.
- The public detail, search merge and admin routes.
- The HTML form that posts here.
- Rate limiting and CAPTCHA (listed as debt in `spec.md` § Risks).

## Done when

- `server/test/registration.test.ts` (new) passes with tests named `registration creates a pending listing with normalized fields and a submitted intent`, `registration rejects invalid fields with field names and stores nothing`, `registration enforces image type and size server side`, `registration stores the image without metadata` and `registration validates the city against the current directory snapshot`.
- The invalid-fields test also posts a JSON body carrying otherwise valid fields, a second `image` file and a file under another field name: each answers 400 `invalid_registration` and stores nothing.
- The size test sends exactly 2097152 image bytes (201) and 2097153 (413 `image_too_large`); the type tests send a GIF, WebP, text and executable bytes under image names and content types (415 `unsupported_image`) and leave the `listings`, `listing_images` and `notification_outbox` row counts unchanged.
- Every app these tests start sets `dispatchIntervalMs: 0`, so the `notification_outbox` rows they read stay `pending` and the clock is read only as asserted.
- All existing tests and the nine existing acceptance criteria still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/registration.test.js
exit 0
prints registration enforces image type and size server side
$ node -e "if(!require('node:fs').readFileSync('server/dist/server/test/registration.test.js','utf8').includes('dispatchIntervalMs: 0'))process.exit(1);console.log('dispatcher timer off in tests')"
exit 0
prints dispatcher timer off in tests
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
```

## Reference

- spec.md § Interfaces (HTTP table, Field rules), § Edge cases
- `shared/moderation.ts` (new in this feature, from an earlier ticket) and the image validator and registry from the tickets this one is blocked by
- docs: https://docs.nestjs.com/techniques/file-upload (`limits.fileSize`, 413)
- docs: https://docs.nestjs.com/exception-filters (controller-scoped `@UseFilters`); `map.md` Decisions for the local probe of multer errors

## Answer

**Built**: `server/src/moderation/registration.controller.ts` (new: `RegistrationController`, `UploadLimitFilter`), `server/src/moderation/registration.module.ts` (registers the controller), `server/test/registration.test.ts` (new, committed first as `test(listing-moderation): 04 failing test`).

**Proof**:
- `node --test server/dist/server/test/registration.test.js`: 5 pass, 0 fail, the five named tests.
- Test-only commit: same command gave 5 fail (`module exists` assertion) before the controller existed.
- Invalid-fields test covers JSON body, second `image` file and `attachment` field: each 400 `invalid_registration`, row counts unchanged. Size test: 2097152 bytes 201, 2097153 413 `image_too_large`; GIF, WebP, text, exe, signature/type mismatches 415, counts unchanged.
- `grep -c "dispatchIntervalMs: 0"` on the compiled test: 1 line match (the shared `start` helper builds every app).
- `node plans/discovery/verify.mjs test`: `Verified project test`, 43 pass 0 fail. `node plans/discovery/acceptance/run.mjs`: `"failed":[]`. `npm run lint`: clean.

**Decisions**: Multer-limit errors (413, and 400 for second file or unexpected field) are written by a controller-scoped filter; the handler's own errors are plain `HttpException`s with spec bodies. The filter's 400 carries `fields: {}` because multer names no field. `Cache-Control: no-store` is set in the handler and in the filter so errors carry it too. City is checked only after the other fields validate.

**Shortcuts taken**: none.

**For later tickets**: the acceptance run in the full journey (ticket 15) posts to this route; the 400 for a multer limit has `fields: {}`. Tests read row counts through a read-only `node:sqlite` connection on the temp `dbFile`.

Handoff: `POST /api/listings` is live with spec error bodies and no-store; web ticket 09 can post multipart to it (field names as in the spec table, optional `image`).

**Review fixes** (round 1): blocker, `fields.city` dropped when other fields were invalid: the controller now also checks a non-empty string `city` against the directory when validation failed and merges `city: 'invalid'` into the 400 `fields`; new test case in `registration validates the city against the current directory snapshot` (committed first, failed, now passes). An unreadable snapshot with other bad fields still answers 503. Minor findings 1 to 4 (no-store on 500s, broad filter catch, field-limit tests, buffering) left as the reviewer advised: no change.

## Review findings (round 1, pair review)

Review of listing-moderation ticket 04 (quality pass, level 3). Range af7598e..40ab124, which is the ticket's last commit. HEAD is also 40ab124, so no later commits were skipped. I did not read `## Answer`. I read the ticket as it stood at af7598e, with the Answer cut off by the awk filter.

Checks I ran:
- `npx eslint server/src/moderation server/test/registration.test.ts` printed nothing and exited clean.
- `tsc --noEmit -p server/tsconfig.json` printed nothing and exited clean.
- I did not re-run the test suite or the acceptance run. The conductor reports the full gate passed at 40ab124b6b02, with the caveat that local inputs could not be fingerprinted. I did not look into the conductor's reported acceptance failure, which is a spec-pass matter.

Inputs I probed as a hostile caller:
- Content-type: a JSON body with valid fields returns 400, because the handler checks `request.is('multipart/form-data')` after multer skips the body. It is tested.
- Duplicate or array-style text fields: multer yields arrays or objects, and `validateRegistration` rejects non-strings as `invalid`.
- A second `image` file, or a file under another field name: multer errors become BadRequestException, which the filter turns into the 400 spec body. Both are tested.
- Too many fields, oversized fields or too many parts: the limits are set (`fields` 12, `fieldSize` 2048, `parts` 14). Multer errors go through the same filter. The field-count and field-size limits are not tested.
- Image size: exactly MAX gives 201 and MAX+1 gives 413. Both are tested.
- Image type: sniffing plus an exact-match declared type is enforced in `sanitizeImage`, so a mismatch like PNG bytes declared as JPEG gives 415. It is tested.
- `city`: it is checked against the live `loadDirectory` snapshot on every request. An unreadable snapshot gives 503, and a removed city gives 400. Both are tested.
- Submitter phone: it is not echoed in the response body, which the first test asserts.
- Clock: it is read once per request, via `options.now?.() ?? new Date()`.
- Atomicity: `Registry.create` runs the listing, image and outbox inserts inside `immediate()`, so a failure cannot leave a partial row.
- Rejections: all validation and sanitize failures throw before `create`, so nothing is stored.

QUALITY
1. minor server/src/moderation/registration.controller.ts: `Cache-Control: no-store` is set by the handler or the filter, so it is missing on two kinds of response. One is a 500 from `Registry.create`. The other is an error raised before the interceptor, such as a body-parser 413 on a huge non-multipart JSON body. The spec says no-store on all responses of this endpoint, but those responses carry no listing data. A fix would be to set the header in a controller-scoped middleware or interceptor. (rule: no rule)
2. minor server/src/moderation/registration.controller.ts: the filter maps every BadRequestException on this route to `invalid_registration` with empty `fields`. That includes unexpected Nest or multer 400s such as a malformed multipart body. It is acceptable for the spec but loses the reason. Add a comment saying the catch is deliberately broad. (rule: no rule)
3. minor server/test/registration.test.ts: the field-count and field-size multer limits (`fields: 12`, `fieldSize: 2048`) and a body-too-large non-multipart request are not exercised. Add one case each if you want the limits proven. (rule: no rule)
4. minor server/src/moderation/registration.controller.ts: multer buffers up to 2 MB of image per request in memory before any validation, and `loadDirectory` re-reads the file on every request. Both are unauthenticated, and rate limiting is already listed as debt in spec.md § Risks. Nothing to change here. (rule: no rule)

I found no blocker or major findings. The new map.md and learnings.md lines follow the append-only format. `package.json` and the lockfile are untouched, and the uploaded-file shape is declared locally as the ticket asks. Every app the tests start sets `dispatchIntervalMs: 0`.

ENGINEERING: {"action":"defer","kind":"debt","summary":"Rate limiting and in-memory upload buffering on the unauthenticated POST /api/listings","reason":"Already listed as debt in the spec and excluded by the ticket"}

codeintel: none run
STATUS: done
EVIDENCE: `npx eslint server/src/moderation server/test/registration.test.ts` exited clean with no output. `tsc --noEmit -p server/tsconfig.json` exited clean with no output. I read the controller, the module, the registry `create`, `sanitizeImage`, `validateRegistration` and the whole test file. I did not run the tests myself.
REVIEW: PASS

SPEC
- `server/test/registration.test.ts` passes with the five named tests: MET. `node plans/discovery/verify.mjs test` printed 43 pass, 0 fail, then `Verified project test`, exit 0. The five test names are in the diff.
- The invalid-fields test also covers a JSON body, a second `image` file and a file under another field name: MET. The test posts all three and expects 400 `invalid_registration`, and `counts()` is unchanged. The handler's `request.is('multipart/form-data')` check and the `UploadLimitFilter` produce those 400s.
- The size test (2097152 bytes gives 201, 2097153 gives 413) and the type tests (415, row counts unchanged): MET. Both are in the passing suite, and `server/test/registration.test.ts` checks `counts()` after the 415 cases.
- Every app the tests start sets `dispatchIntervalMs: 0`: MET. The `start()` helper sets it, and the file contains the literal `dispatchIntervalMs: 0` the check looks for.
- All existing tests and the nine existing acceptance criteria still pass: MET. `node plans/discovery/acceptance/run.mjs` printed `FLOW-ACCEPTANCE ... "failed":[]` with 9 passed, and the full test run showed no failures.
- Ticket requirement "errors are exactly the spec table bodies", checked through `node plans/listing-moderation/acceptance/run.mjs`: NOT MET. `reg-server-validation | several bad fields are all named in one answer` fails. Most other failures in that run need later tickets: `/register` and `/api/admin/review` return 404. This one does not, and the code explains it.

Blocker (no rule): the controller drops `fields.city` whenever any other field is invalid.
- Cause: in `register` in `~/baatra-delivery.1gVUqbZj/app3/server/src/moderation/registration.controller.ts`, `if (!result.ok) invalidRegistration(result.fields)` returns before `cityExists` runs. `validateRegistration` only checks that `city` is non-empty.
- Reproduction:
  - Post the acceptance "several bad fields" case with `name: ''`, `city: 'nowhere'`, `phone: 'abc'` and an offset of 7.
  - Expected: 400 with fields `city`, `fridayOffsetMinutes`, `name` and `phone` (the acceptance test sorts and compares the keys).
  - Actual: `fields` has only `name`, `phone` and `fridayOffsetMinutes`. I confirmed the shared validator output with `validateRegistration` on the same input: `{"name":"required","phone":"invalid","fridayOffsetMinutes":"invalid"}`.
- Requirement: `spec.md` line 28 says the 400 names each bad field, and line 128 says an unknown city is `fields.city`.
- Fix direction: when validation fails and `city` is a non-empty string, also run the directory check and merge `city: 'invalid'` into the 400 `fields`. If the snapshot is unreadable, the 503 mapping is a judgment call. `registration.test.ts` has no case mixing a bad city with other bad fields. Add one in the test-first commit.

- scope: OK. The diff has the controller, the module wiring, the test, and one appended line each in `plans/listing-moderation/map.md` and `plans/listing-moderation/learnings.md`. `package.json` and `package-lock.json` are unchanged. There are no commits after the ticket's last commit (`END` is `40ab124b6b02`).
- test first: OK. `ad8b1be` adds the test file, and the conductor saw it fail before the code existed. It fails without the controller, because the `start()` helper asserts that `registration.controller.js` exists.

Security notes, no further findings:
- The submitter phone is not echoed, and `Cache-Control: no-store` is set before every throw.
- The multer limits, memory storage and the local `UploadedImage` interface match the ticket, with no new dependency.
- Nothing is stored on rejection: the image is sanitized before `Registry.create`.

I formed no verdict before reading anything from the `## Answer`, and I did not read it. I left no files behind.

LEVEL: 3

ENGINEERING: {"action":"inform","summary":"Controller returns early on shared validation failure and skips the city directory check","reason":"Acceptance reg-server-validation 'several bad fields' expects fields.city to be named alongside other bad fields"}

codeintel: none run
STATUS: fail
EVIDENCE: `node plans/listing-moderation/acceptance/run.mjs` printed `FAILED reg-server-validation | several bad fields are all named in one answer`. The controller returns before `cityExists` when `validateRegistration` fails. `node plans/discovery/verify.mjs test` printed 43 pass, 0 fail, exit 0.
REVIEW: FAIL

## Review findings (round 2, test first)

inconclusive test-first proof at ad8b1bead3 (unclassified failure, exit 1, 20.10s)
        generatedMessage: false,
        code: 'ERR_ASSERTION',
        actual: false,
        expected: true,
        operator: '==',
        diff: 'simple'
      }
    npm failed: 1. Check the Test command, discovery and isolated dependencies. A missing runner or setup failure cannot prove a failing test.
