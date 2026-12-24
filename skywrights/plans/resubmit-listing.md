# Plan: correct and resubmit a rejected listing

Story 1.7 (FR7, web only) and the resubmit link of Story 1.4 in `Docs/bmad/epics.md`.

## Goal

An owner whose listing was rejected opens the private link in the rejection message, sees the reason above the form they filled in before, corrects it and sends it again. The listing is then back in the admin's queue, and the owner gets the usual confirmation.

I tried this design in a throwaway copy, in Chromium and with a database file made by today's code. "In a trial" below means that copy. Nothing of it is in this repo.

## Choices to check before you merge

Nobody could answer questions, so each of these is my assumption.

1. **Two approved acceptance tests change.** The moderation plan said "no resubmit link", because Story 1.7 was out of scope then. Its tests check that, so they must now ask for the link. See "Files".
2. **A link works once and has no end date.** It stops working when the owner has resubmitted. A new rejection sends a new link. An owner has no account, so someone who opens an expired link would be stuck.
3. **Whoever has the link can change every field,** the WhatsApp number too. The confirmation goes to the number that is in the form when it is sent.
4. **The owner can also remove the photo.** The story only names replacing it. But the example in the PRD is a rejection because of the photo, and a photo is optional. Without this, an owner who has no other photo can't fix the listing.
5. **A resubmitted listing keeps its first submission time,** so it is at the front of the queue, not at the end. Story 1.5 sorts by that time.
6. **The admin page approves only the version the admin saw.** Until now a listing never changed after it was sent. From now on, an admin could have a listing open while a colleague rejects it and the owner replaces the photo. "Approve" would then publish a photo that nobody checked.
7. **The server needs to know its public address** to write a full link. New setting: `BAATRA_PUBLIC_URL`. If it isn't set, the link uses the address that the server prints when it starts.

## Done when

"The new tests" are `server/test/resubmit.test.ts` and `web/test/resubmit.test.mjs`.

1. A rejection captures this message for the WhatsApp phone, with the link on its own line: `הרישום של "NAME" לא אושר. סיבה: REASON` and then `לתיקון ושליחה מחדש: ADDRESS/resubmit#CODE`. CODE is 64 random hex characters and differs for each rejection. With `BAATRA_PUBLIC_URL=https://baatra.example`, ADDRESS is that. Without it, ADDRESS is what the server prints when it starts. `BAATRA_PUBLIC_URL=baatra npm start` stops with exit code 1 and names the setting.
2. `GET /api/resubmit` with the header `Authorization: Bearer CODE` answers 200 with the nine form fields, the reason and whether there is an image, and nothing else. `GET /api/resubmit/image` answers with the stored image.
3. `POST /api/resubmit` with a corrected form answers 200 `{"status":"pending"}`. The same listing, with the same id and the new values, is in `/api/admin/review`, before a listing that was registered after it. Search and `/api/listings/ID` don't show it before it is approved. One more message is captured, with the existing confirmation text.
4. A new JPEG or PNG replaces the old image, and the old bytes are no longer in `listing_images`. Without a new image the old one stays. With "remove" there is none.
5. Without a code, with a made-up code, with the listing's id as the code, or with a used code, all three requests answer the same 403 `{"error":"invalid_link"}` with `Cache-Control: no-store`, and nothing changes. When the same code is sent twice at the same moment, one answer is 200 and the other 403, and one confirmation is captured.
6. A wrong form answers as `/register` does today: 400 with the names of the wrong fields, 415 for a GIF, 413 for an image of 2 MiB plus one byte. After each of them the listing is still rejected with its old values, no message is captured, and the link still works.
7. In Chromium at 320 px, the link from the captured message opens `תיקון ושליחה מחדש`, with the reason under `סיבת הדחייה` and every field filled in, the city and the image too. After a correction and `שליחה לבדיקה`, the page shows the success text of `/register`, without the form. When the link is opened again, it shows `הקישור אינו תקף. אולי כבר שלחתם תיקון, או שיש הודעה חדשה יותר עם קישור אחר.` CODE is in no address that the browser requests. The page doesn't scroll sideways, and every control is at least 44 by 44 px and has a name.
8. An admin opens a listing. Then it is rejected and resubmitted. When this admin now clicks `אישור`, the server answers 409, the page shows the existing `הרישום כבר טופל. רשימת הממתינים עודכנה`, and the listing is still pending.
9. A database file from before this change, with a pending, an approved and a rejected listing and an image, opens with the new code. Its rows are the same, the new table is empty, and `schema_migrations` has one row more. Opening it again changes nothing. After that, the code of commit `b40ab65` still starts on the same file and shows its approved listing in the search.
10. What works today still works: `npm test`, `npm run typecheck` and `npm run lint` pass with nothing skipped, and `node plans/listing-moderation/acceptance/run.mjs` passes 26 of 26. `web/test/register.test.mjs` and `web/test/register-body.test.mjs` pass unchanged.

## Files

Server and shared:
- `server/src/moderation/migrations.ts` (protected): the next step, with the new table.
- `server/src/moderation/registry.ts` (protected): make a link when a listing is rejected, find a listing by its code, resubmit in one transaction, and compare the version when approving. All SQL is in this file today.
- `server/src/moderation/registration.controller.ts` (protected): the three requests. They share the form and image checks of `POST /api/listings`.
- `server/src/moderation/resubmit.guard.ts` (new, in a protected folder): checks the code before the server reads an upload.
- `server/src/moderation/admin.controller.ts` (protected): approving takes the version that the admin saw.
- `server/src/notifications/messages.ts` (protected): the line with the link.
- `server/src/notifications/dispatcher.ts` (protected): puts the address and the code together when it sends.
- `server/src/directory.service.ts` (protected): only the new option in `DirectoryOptions`.
- `server/src/directory-app.ts` (protected): serves the page `/resubmit`, and checks the public address.
- `server/src/main.ts` (protected): reads `BAATRA_PUBLIC_URL`.
- `shared/moderation.ts` (protected): the type of the answer in line 2.

Web:
- `web/src/routes.ts`: `/resubmit` opens the new page.
- `web/src/pages/Resubmit.tsx` (new): the page.
- `web/src/register/ListingForm.tsx` (new): the form, moved out of `Register.tsx`, so that both pages use the same one.
- `web/src/pages/Register.tsx`: uses `ListingForm.tsx`. Nothing changes for the owner.
- `web/src/register/register-api.ts`: sends the form to either address, and knows the answer 403.
- `web/src/register/resubmit-api.ts` (new): loads the listing and its image.
- `web/src/register/resubmit.css` (new): the box with the reason and the image part.
- `web/src/admin/admin-api.ts` (protected): approving sends the version that the admin saw.
- `web/src/pages/Admin.tsx` (protected): passes that version on. Nothing changes on the screen.

Tests and docs:
- `server/test/resubmit.test.ts` (new): lines 1 to 6, 8 and 9.
- `web/test/resubmit.test.mjs` (new): line 7.
- `web/test/admin.test.mjs`: one new test for line 8. The existing tests stay as they are.
- `server/test/notifications.test.ts`: the shared `setup` gets a public address. Without one, the test "dispatcher logs one line per failed attempt" gets another error than the one it expects. No expected value changes.
- `server/test/registry.test.ts`: the exact number of migrations in the first test goes up by one.
- `plans/listing-moderation/acceptance/story_6_notification_intents_with_retry.test.mjs` (protected): in the first test, the exact rejection text gets the line with the link, and the check "no resubmit link" becomes "exactly one link, to this server, with 64 hex characters". The check of the stored payload stays. The quoted requirement above it gets a note that names this plan.
- `plans/listing-moderation/acceptance/story_8_the_whole_journey.test.mjs` (protected): the exact text of the one rejection message, in the same way.
- `README.md`: the page, the setting, what the database file now also stores, and that the command which prints the captured messages also prints private links. "A rejected listing cannot be resubmitted" goes away.

In a trial, exactly four existing tests failed: the one in `notifications.test.ts`, the one in `registry.test.ts`, and `notify-intents` and `journey-browser` in the acceptance tests. No test is removed or skipped, no warning is silenced, and no package is added. `plans/listing-moderation/spec.md` stays as it is, as the record of that plan.

## Stored data

- **Today:** the SQLite file from `DIRECTORY_DB_FILE` has listings, images and messages. I can't see your file. The README says that all data is synthetic and nothing is live. This only counts, and says how many rejected listings there are: `SELECT status, count(*) FROM listings GROUP BY status`.
- **What changes:** one new, empty table. A row in it is a link that still works. No existing row is changed, so there is nothing to convert, no script and no dry run.

  ```sql
  CREATE TABLE resubmit_links (
    listing_id TEXT PRIMARY KEY REFERENCES listings (id),
    token TEXT NOT NULL UNIQUE
  );
  ```

- **Listings that were rejected before this change** are left alone. They get no link and no second message, and their owners can register again. A rejection message that is still waiting to be sent goes out without a link.
- **A resubmission overwrites the old values and the old image.** No earlier version is kept, and the old image can't be brought back. The rejection reason and who rejected it stay with the listing until the next decision.
- **What starts it:** the first `npm start` with the new code on a file adds the table by itself. Merging alone starts nothing. A second start skips it.
- **The way back:** start the old code on the same file. It ignores the table, and rejected listings are final again. A listing that was already resubmitted is a normal pending listing for it. In a trial this worked, and the open links still worked after going forward again. There is no point of no return.
- **Before the first start on a file you want to keep:** stop the server and copy the file, with the `-wal` and `-shm` files next to it if they exist.
- **The plans for Story 1.8 add a table in the same place.** The change that is merged second takes the next number. Don't open one database file with both branches before that: both would call their table step 2, and the second one would be skipped.

## Not included

- Resubmitting through WhatsApp, a live WhatsApp channel, and Supabase.
- A way to ask for a lost link. If a message fails ten times, it is given up, as today.
- Editing a pending or an approved listing, or withdrawing one.
- Showing the admin that a listing was rejected before, and why. The reason stays stored, so this can be added later.
- A limit on the number of requests, which is already a known limit in the README. A code of 64 random hex characters can't be guessed.

## The way I chose

**A random code for each rejection, in its own table.** The rejection and its code are saved in one transaction. Resubmitting checks the code again and deletes it, also in one transaction, so it can't be used twice.

**The code stands after the `#` in the link.** A browser doesn't send that part to a server, so the code isn't in the logs of a server or a filter on the way. The page sends it in a header, as the admin page does with its token.

**The code is stored as it is, not as a digest.** The captured messages in the same file hold the full link anyway, so a digest would protect nothing today. Look at this again when a real WhatsApp channel comes.

Three details for the builder:
- The list of cities loads after the form. In a trial, the city stayed empty because of this. Show the form when the cities are there. If a city is no longer in the list, the owner has to choose one.
- A second link opened in the same tab changes only the part after the `#`, and the page isn't loaded again. Listen for `hashchange`.
- The image needs the header too, so fetch it and show it as `Admin.tsx` does.

**Rejected: store a resubmission as a new listing,** and leave the old one rejected. Choice 6 would then need no code. But the story says that the listing itself becomes pending again, and every correction would leave a dead copy with the owner's phone numbers.

**Also rejected: leave the link out when no public address is set.** Then both acceptance tests would pass unchanged. But an owner could get a rejection without a link, and nobody would notice.
