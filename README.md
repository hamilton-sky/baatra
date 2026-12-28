# באתרא · Baatra

Baatra is a Hebrew RTL directory of synthetic local businesses. Use Node.js 24 and npm 11.

```sh
npm ci
npx playwright install chromium
npm run build
npm run typecheck
npm run lint
npm test
npm start
```

Open [localhost:3000](http://127.0.0.1:3000/) after the server starts. The same loopback server serves the page and the API. Set `PORT=0` to let the OS select a port and use the URL printed by the server. The focused browser suite is `npm run test:web`, and `npm run test:server` runs only the server tests.

## Local directory data

The discovery fixture lives in `server/data/directory.json`. Use `DIRECTORY_FILE=/absolute/path/to/directory.json npm start` to point the server at an isolated copy. To update a running instance, write a complete, valid replacement to a temporary file in the same directory, then rename it over the active file. The next request reads the replacement. Reload the browser to refresh its city list. Numbers in the directory are synthetic and should never be dialed.

## Local registration and moderation

A business owner registers a listing at `/register`, an admin approves or rejects it at `/admin/review`, and an approved listing shows in search and at its own page. Everything runs locally with synthetic data. The server makes no external call.

Settings, all read when the server starts:

- `DIRECTORY_DB_FILE`: absolute path of the SQLite file that keeps registrations and searches that found nothing. Unset means an in-memory store that is lost on exit, and the server logs a warning.
- `BAATRA_ADMINS`: comma-separated `id:sha256hex` entries, one per admin. The admin page sends the token as a bearer header, and the server compares its SHA-256 with the stored digest. A malformed entry stops the server at start. Unset means no admin can sign in.
- `BAATRA_PUBLIC_URL`: the address that owners open the site at, for example `https://baatra.example`. The private link in a rejection message starts with it. Any other value, also an address with a path, stops the server at start. Unset means the address that the server prints when it starts.
- `DIRECTORY_FILE` and `PORT`: as described above.

A token is at least 32 random characters and is never committed. Print the digest of a token with:

```sh
node -e "console.log(require('node:crypto').createHash('sha256').update(process.argv[1]).digest('hex'))" <token>
```

Start the demo with an admin named `demo`:

```sh
DIRECTORY_DB_FILE=/absolute/path/to/registry.sqlite BAATRA_ADMINS=demo:<digest> npm start
```

Pages:

- `/register`: the registration form.
- `/resubmit#<code>`: the private link in a rejection message. It shows the reason and the filled-in form, and the corrected listing goes back to the review queue. The link works once and has no end date. Whoever has it can see and change the listing.
- `/admin/review`: the review queue. Enter the token to list pending listings, approve one, or reject it with a required reason.
- `/admin/zero-results`: the searches that found nothing, counted by category and city, the most frequent first, with a filter by city. It takes the same token. Type the address: no other page links to it.
- `/listing/<id>`: the public page of an approved listing. Pending and rejected ids answer 404.

Notifications about a registration, approval or rejection go to a `local-capture` adapter. It writes each message to the `captured_notifications` table and never sends anything to WhatsApp. Read them with `node:sqlite`. This also prints the private links that still work, so don't share the output:

```sh
node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(process.argv[1],{readOnly:true});console.log(db.prepare('SELECT recipient, body, captured_at FROM captured_notifications ORDER BY captured_at').all())" /absolute/path/to/registry.sqlite
```

The SQLite file also keeps the code of each private link that still works, in the `resubmit_links` table. A file from an older version gets this table at the first start. A resubmission overwrites the old values and the old image. A listing that was rejected before this table existed has no link, so its owner has to register again.

Known limits:

- An owner who lost the message with the link can't ask for a new one.
- There is no rate limit. Anyone can push up a count of searches that found nothing by sending many searches.
- The counts of searches that found nothing cover all time. There is no filter by period, no removal of old rows and no export, and a gap stays in the list after a business is found for it.
- A searcher who finds nothing gets no offer to be told later, and taps on a phone number are not stored.
- Images are stored unscaled.
- `node:sqlite` is a release candidate module.
- Supabase and a live WhatsApp channel are the next dependencies.

## Searches that found nothing

The server stores a row in the `zero_result_searches` table for every search that finds no business: its category, its city and the time in UTC. The words that were typed are not stored. A search with "open now" counts too, so searches at night and on Shabbat raise the count. A search without a category shows as `ללא קטגוריה`.

The search box waits half a second after the last letter, so a typed word usually counts once. Someone who pauses longer in the middle of a word counts twice.

A `DIRECTORY_DB_FILE` from before this table existed gets it at the first start with the new code, and none of its rows change. Before that first start, stop the server and copy the file, with the `-wal` and `-shm` files next to it if they exist. To go back, start the older version on the same file: it ignores the new table.

## Pending launch work

Supabase migrations, live notification channels, owner and admin accounts, tracking and opt-in, paid services, public prerender and SEO metadata delivery, live hosting, and Netfree launch checks remain pending. Local SQLite migrations already exist.
