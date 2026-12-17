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

## Pending launch work

Supabase and migrations, owner and admin accounts, tracking and opt-in, paid services, public prerender and SEO metadata delivery, live hosting, and Netfree launch checks remain pending.
