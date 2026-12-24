# Plan: resubmit-listing-teammate

Story 1.7 (FR7, web only) in `Docs/bmad/epics.md`, and the resubmit link that Story 1.4 asks for in the rejection message.

## Goal

A business owner whose listing was rejected opens the private link in the rejection message, sees the reason and the form filled with what they sent, corrects it and sends it again. The same listing then waits in the admin's queue, and the owner gets the usual confirmation.

## Done when

"The server test" is `server/test/resubmit.test.ts` and "the browser test" is `web/test/resubmit.test.mjs`. Both run with `npm test`.

- **The message.** The server test rejects a listing and reads the captured message. It is today's text with the reason word for word, then a new line `לתיקון ולשליחה מחדש: http://127.0.0.1:3000/resubmit#TOKEN`, where TOKEN is 43 characters of `A-Z a-z 0-9 _ -`. Two rejected listings get different tokens. After a simulated outage, the retried message has a link that works. The confirmation and approval messages have no link.
- **Reading.** With the token in the header `Authorization: Bearer TOKEN`, `GET /api/resubmit` answers 200 with exactly the nine form fields, `rejectionReason` and `hasImage`. `GET /api/resubmit/image` answers the stored image, or 404 if there is none. Both answers have `Cache-Control: no-store`.
- **Without a valid link.** The server test calls both GETs and `POST /api/resubmit` with no token, an empty one, a made-up one, a listing id, a token that was already used and an admin code. Each call answers 403 `{"error":"forbidden"}`, also with `no-store`, and nothing in the database changes. A valid token reads and changes only its own listing.
- **Sending again.** A valid `POST /api/resubmit` answers 200 `{"id", "status":"pending"}` with the same id as before. The listing is in `GET /api/admin/review` with the corrected fields and its original submission time, and has no rejection reason or reviewer. One new `submitted` message goes to the WhatsApp phone in the corrected form. The listing stays out of search and `/api/listings/ID` until an admin approves it.
- **One use.** After a successful resubmit the same link answers 403 on all three calls. Two resubmits sent together give one 200 and one 403, and one confirmation. If the listing is rejected again, the new message has a new link that works, and the old one still answers 403.
- **Wrong input.** A missing or invalid field and an unknown city answer 400 with the field names, an image over 2 MB answers 413, and a file that isn't a real JPEG or PNG answers 415, the same as `POST /api/listings`. The listing stays rejected, its data and image are unchanged, no message is queued, and the link still works.
- **The image.** Sending without a file keeps the stored image. Sending a new one replaces it: `listing_images` has one row for the listing, with only the new image.
- **The page.** In Chromium at 320 px, `/resubmit#TOKEN` shows the reason above the form, all nine fields filled in and the current image. Sending shows `העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.` and hides the form. A missing, wrong or used link shows `הקישור אינו תקף או שכבר נעשה בו שימוש` and no form. When loading or sending fails for another reason, a Hebrew error appears, and a failed send keeps what was typed. The page has no sideways scroll, every control is at least 44 by 44 px, and no request address contains the token.
- **The stored data.** The server test opens a synthetic database file made with today's tables, holding a pending, an approved and a rejected listing, one of them with an image, and an undelivered rejection message. After opening, those rows are unchanged, the new table is empty, and that message goes out without a link. Opening the file again changes nothing. By hand, for the way back: `main` from before this change starts on a synthetic file that the new version has used, and a resubmitted listing is in its queue.
- **What works today still works.** `npm test`, `npm run typecheck` and `npm run lint` pass with nothing skipped, `node plans/listing-moderation/acceptance/run.mjs` ends with status `passed`, and `web/test/register.test.mjs`, `web/test/register-body.test.mjs` and `server/test/notifications.test.ts` pass unchanged.

## Files

- `server/src/moderation/migrations.ts` (protected): append one step, the table `resubmit_tokens`. Existing steps are not edited.
- `server/src/moderation/registry.ts` (protected): make a token when a listing is rejected, find a listing by its token, and resubmit in one transaction.
- `server/src/moderation/registration.controller.ts` (protected): the three `/api/resubmit` routes. The form and image checks of `POST /api/listings` are shared, not copied.
- `server/src/moderation/resubmit.guard.ts` (new, in a protected folder): checks the token before the upload is read.
- `server/src/moderation/registration.module.ts` (protected): registers the guard.
- `server/src/notifications/messages.ts` (protected): the line with the link.
- `server/src/notifications/dispatcher.ts` (protected): builds the link when it sends a rejection message.
- `server/src/directory.service.ts` (protected): one new option, `publicUrl`, in `DirectoryOptions`. Search and detail don't change.
- `server/src/main.ts` (protected): reads the new setting `BAATRA_PUBLIC_URL`.
- `server/src/directory-app.ts` (protected): serves the page at `/resubmit`.
- `shared/moderation.ts` (protected): the type of the `GET /api/resubmit` answer.
- `web/src/routes.ts`: `/resubmit` opens the new page.
- `web/src/pages/Resubmit.tsx` (new): the page.
- `web/src/pages/Register.tsx`: uses the shared form. Nothing changes for the person registering.
- `web/src/register/ListingForm.tsx` (new): the form, moved out of `Register.tsx`, with optional starting values.
- `web/src/register/register-api.ts`: reading the server's answer to a sent form is shared with the resubmit request.
- `web/src/register/resubmit-api.ts` (new): the three requests with the token in the header.
- `web/src/moderation.css`: the style of the reason and the current image.
- `server/test/resubmit.test.ts` (new): the server tests above, and that a malformed `BAATRA_PUBLIC_URL` stops the start.
- `web/test/resubmit.test.mjs` (new): the browser tests above.
- `server/test/registry.test.ts`: "registry applies migrations once and keeps rows across reopen" expects exactly 1 row in `schema_migrations`. The number goes up by one and stays exact.
- `server/test/spa-shell.test.ts`: adds `/resubmit` to the list of pages that get the shell.
- `plans/listing-moderation/acceptance/story_6_notification_intents_with_retry.test.mjs` (protected): the first test expects the rejection message without a link and asserts `no resubmit link`. It will expect the exact new text, with one link of the exact form above, and no link in the other messages. The comment that quotes the old requirement is corrected.
- `plans/listing-moderation/acceptance/story_8_the_whole_journey.test.mjs` (protected): the exact text of the captured rejection message gets the same new line.
- `README.md`: the new page and setting, and "A rejected listing cannot be resubmitted" leaves the known limits.

No test is removed or skipped. No package is added. `plans/listing-moderation/spec.md` stays as the record of the earlier work: its "no resubmit link" is replaced by this plan.

## Stored data

- **Today:** the SQLite file named by `DIRECTORY_DB_FILE` has listings, images and messages. I had no real file to look at. The README says all data is synthetic and local, so I assume there is none to protect (assumption).
- **New table `resubmit_tokens`:** `listing_id` (primary key, refers to `listings`), `token` (unique) and `created_at`. A row exists only while its listing is rejected. No existing table or row changes.
- **Listings rejected before this change get no link.** Their message has already gone out. No row is filled in, so there is no script and no odd row. A rejection message that is still waiting goes out in its old form. Those owners register again, as today.
- **What starts it:** the server applies new steps by itself, so **the first start after the merge adds the table.** Copy the database file first if it holds anything you want to keep.
- **The step number:** two unmerged branches for the zero-results list, `ai/zero-results-teammate` and `claude/zero-results`, also append a step number 2. Whichever change is merged second must take the next number. Otherwise a database that already has a step 2 silently skips the other one. The builder checks `main` right before finishing.
- **The way back:** start the previous version on the same file. It ignores the new table. The links stop working until the new version runs again. There is no point of no return.

## Choices where the documents are open (all assumptions)

- **The link has the token after a `#`.** Browsers don't send that part to a server, so the token stays out of server logs and referrer headers. The page sends it in a header.
- **The link's address comes from a new setting,** `BAATRA_PUBLIC_URL`, for example `https://baatra.example`. Unset, it is `http://127.0.0.1:` and the `PORT`, or 3000. It is never taken from the request, because a caller could fake that. A value that isn't a plain http or https address stops the start. With `PORT=0` you have to replace the port in the link by hand.
- **The link works once and doesn't expire.** It ends when the owner resubmits. An owner may need weeks for a new photo, and nothing in the documents names a limit.
- **Whoever has the link can use it,** also if the owner forwards it. There are no owner accounts yet.
- **The token is stored readable, not hashed,** because a message that failed has to be sent again with the same link. The captured message in the same file contains it anyway. It isn't in the message queue's payload, a log or an admin answer.
- **The listing keeps its place by original submission time,** so it comes before newer ones. The owner has waited already, and the queue is sorted by `created_at`.
- **The old reason is cleared on resubmit,** and the admin sees no sign that the listing was rejected before. The earlier message stays in the message tables.
- **All fields can be changed,** also the WhatsApp phone. The confirmation goes to the new number.
- **A missing, wrong or used link gets the same answer,** so nobody can learn whether a listing exists.

## Not included

- Resubmitting by WhatsApp, a live WhatsApp channel, and Supabase.
- Removing the image without sending another one. An owner whose image was the problem sends a new one, or registers again without an image.
- New links for listings that are already rejected, sending a lost link again, and an end date for links.
- A "resubmitted" mark or the earlier reason in the admin's queue.
- Changing a pending or approved listing.
- A rate limit. There is none today, and a random 256-bit token can't be found by trying.

## The way chosen

A random token in its own table, made in the same transaction as the rejection and deleted in the same transaction as the resubmit. So a link can't exist for a listing that isn't rejected, and two clicks can't both win. The listing keeps its id, and the form and all its checks are the ones registration uses.

**Rejected: a signed link** made from the listing id and a server secret. It needs no table, but it needs a new secret to keep, and making it work only once needs stored data anyway.

**Also rejected: a new listing for each resubmit.** It would keep the history, but it leaves copies of the owner's data behind, and the story says the listing's own status changes.
