# Add the registration endpoint with server-side validation

Type: task
Status: open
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

