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

Open [localhost:3000](http://127.0.0.1:3000/) after the server starts. The same loopback server serves the page and the API. Set `PORT=0` to let the OS select a port and use the URL printed by the server. The focused browser suite is `npm run test:web`.

## Local directory data

The discovery fixture lives in `server/data/directory.json`. Use `DIRECTORY_FILE=/absolute/path/to/directory.json npm start` to point the server at an isolated copy. To update a running instance, write a complete, valid replacement to a temporary file in the same directory, then rename it over the active file. The next request reads the replacement. Reload the browser to refresh its city list. Numbers in the directory are synthetic and should never be dialed.

## Local registration and moderation

A business owner registers a listing at `/register`, an admin approves or rejects it at `/admin/review`, and an approved listing shows in search and at its own page. Everything runs locally with synthetic data. The server makes no external call.

Settings, all read when the server starts:

- `DIRECTORY_DB_FILE`: absolute path of the SQLite file that keeps registrations. Unset means an in-memory store that is lost on exit, and the server logs a warning.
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
- `/listing/<id>`: the public page of an approved listing. Pending and rejected ids answer 404.

Notifications about a registration, approval or rejection go to a `local-capture` adapter. It writes each message to the `captured_notifications` table and never sends anything to WhatsApp. Read them with `node:sqlite`. This also prints the private links that still work, so don't share the output:

```sh
node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(process.argv[1],{readOnly:true});console.log(db.prepare('SELECT recipient, body, captured_at FROM captured_notifications ORDER BY captured_at').all())" /absolute/path/to/registry.sqlite
```

The SQLite file also keeps the code of each private link that still works, in the `resubmit_links` table. A file from an older version gets this table at the first start. A resubmission overwrites the old values and the old image. A listing that was rejected before this table existed has no link, so its owner has to register again.

Known limits:

- An owner who lost the message with the link can't ask for a new one.
- There is no rate limit.
- Images are stored unscaled.
- `node:sqlite` is a release candidate module.
- Supabase and a live WhatsApp channel are the next dependencies.

## Pending launch work

Supabase migrations, live notification channels, owner and admin accounts, tracking and opt-in, paid services, public prerender and SEO metadata delivery, live hosting, and Netfree launch checks remain pending. Local SQLite migrations already exist.
