# Discovery verification

The following checks ran on December 17, 2026 against combined revision `373eaafae6b4b905f3a9eb7c759893c91b2780b5` with Node `v24.24.0`. Run the commands from the repository root with `export PATH=/opt/homebrew/opt/node@24/bin:$PATH`. Elapsed times are wall-clock seconds from `/usr/bin/time -p`.

## Project commands

| Command | Exit | Elapsed | Output marker |
| --- | ---: | ---: | --- |
| `node plans/discovery/verify.mjs build` | 0 | 1.40 s | `Verified project build` |
| `node plans/discovery/verify.mjs typecheck` | 0 | 1.38 s | `Verified project typecheck` |
| `node plans/discovery/verify.mjs lint` | 0 | 2.15 s | `Verified project lint` |
| `node plans/discovery/verify.mjs test` | 0 | 5.50 s | `Verified project test` |
| `node plans/discovery/verify.mjs smoke` | 0 | 3.99 s | `Verified project smoke` |

The full project test run reported 17 tests, 17 passes, 0 failures, 0 cancellations, 0 skips and 0 todos. Smoke reported 2 tests and 2 passes with 0 failures, 0 cancellations and 0 skips.

## Acceptance runner

`node plans/discovery/acceptance/run.mjs` exited 0 in 8.22 s. It starts its own server on a dynamic loopback port and checks that the browser uses that origin. Its output reported a 2.454 ms API response completion and a 62.2256669999997 ms city-selection-to-visible-result latency, within the respective 1000 ms and 2000 ms limits.

```text
FLOW-VERIFICATION {"status":"passed","failure_type":null,"executed":9,"passed":9,"failed":0,"skipped":0,"errors":0}
FLOW-ACCEPTANCE {"passed":["local-runtime","city-first","filtered-search","visual-results","economic-results","israel-hours","city-data-reload","resilient-search","local-performance"],"failed":[]}
```

## Separate production Chromium interaction

The independent command below launched the built production entry point with the checked-in data and an OS-assigned port. It exited 0 in 1.48 s. Chromium `153.0.8010.12` used a fresh 320 × 800 CSS pixel context at `http://127.0.0.1:53882`.

- The city selector started with an empty value. The only initial API request was `/api/cities`. Selecting food, entering `Atlas` and enabling Open Now with a blank city still issued no search.
- Explicitly selecting Bnei Brak sent `/api/search?city=bnei-brak&category=food&q=Atlas&openNow=true`. HTTP 200 returned only `atlas-bakery`. Chromium displayed the מאפיית Atlas card and decoded `/storefronts/food.svg`. The API response completed in 2.634 ms and the card heading became visible 19.080 ms after city selection began.
- Switching to Economic showed the same listing in the compact five-column table with no image element and no new search. Bnei Brak, food, `Atlas` and the enabled Open Now filter persisted.
- Clearing Open Now sent one query, `/api/search?city=bnei-brak&category=food&q=Atlas`. HTTP 200 again returned only `atlas-bakery`, and the table showed the same listing. The call link's exact `href` was `tel:+15550100101`. The probe only read the attribute.
- All seven browser requests stayed on the same loopback origin. The page, JavaScript, stylesheet, cities API, filtered search, storefront illustration and search after clearing Open Now each returned HTTP 200. Chromium reported zero failed requests and no HTTP 400 or higher responses.

Run this probe Monday through Thursday from 08:00 inclusive to 22:00 exclusive in `Asia/Jerusalem`, when the checked-in Atlas Bakery is scheduled to be open. The command checks that window before starting the server and reports the current Israel-local time if the window is closed.

<details>
<summary>Production Chromium verification command</summary>

```sh
/usr/bin/time -p env -u DIRECTORY_FILE node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium } from 'playwright';

const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem', weekday: 'short', hour: '2-digit', minute: '2-digit',
  hourCycle: 'h23',
});
const now = new Date();
const parts = localTime.formatToParts(now);
const weekday = parts.find(part => part.type === 'weekday').value;
const hour = Number(parts.find(part => part.type === 'hour').value);
if (!['Mon', 'Tue', 'Wed', 'Thu'].includes(weekday) || hour < 8 || hour >= 22) {
  console.error('Run Monday–Thursday, 08:00–22:00 Asia/Jerusalem (closing time excluded). ' +
    'Current Israel-local time: ' + localTime.format(now));
  process.exit(1);
}

const server = spawn(process.execPath, ['server/dist/server/src/main.js'], {
  env: { ...process.env, PORT: '0' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const origin = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server readiness timeout')), 5000);
    server.once('error', reject);
    server.once('exit', code => reject(new Error('Server exited ' + code)));
    let output = '';
    server.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) {
        clearTimeout(timer);
        resolve(match[0]);
      }
    });
  });
  browser = await chromium.launch();
  const viewport = { width: 320, height: 800 };
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(3000);
  const requests = [];
  const responses = [];
  const failed = [];
  page.on('request', request => requests.push(new URL(request.url())));
  page.on('response', response => responses.push([response.status(), new URL(response.url())]));
  page.on('requestfailed', request => failed.push(request.url()));
  const apiPaths = () => requests.filter(url => url.pathname.startsWith('/api/')).map(url => url.pathname + url.search);
  const searches = () => apiPaths().filter(path => path.startsWith('/api/search?'));

  await page.goto(origin);
  await page.getByRole('status').getByText('בחרו עיר כדי להתחיל בחיפוש').waitFor();
  const city = page.getByRole('combobox');
  const category = page.getByRole('button', { name: 'אוכל', exact: true });
  const keyword = page.getByRole('textbox');
  const openNow = page.getByRole('checkbox');
  assert.equal(await city.inputValue(), '');
  assert.deepEqual(apiPaths(), ['/api/cities']);

  await category.click();
  await keyword.fill('Atlas');
  await openNow.check();
  assert.deepEqual(apiPaths(), ['/api/cities']);
  const filters = '/api/search?city=bnei-brak&category=food&q=Atlas';
  const filtered = page.waitForResponse(origin + filters + '&openNow=true');
  const began = performance.now();
  await city.selectOption('bnei-brak');
  const first = await filtered;
  assert.equal(first.status(), 200);
  assert.deepEqual((await first.json()).results.map(result => result.id), ['atlas-bakery']);
  const card = page.getByRole('article');
  await card.getByRole('heading', { name: 'מאפיית Atlas', exact: true }).waitFor();
  const visibleMs = performance.now() - began;
  const timing = first.request().timing();
  const apiMs = timing.responseEnd;
  assert.ok(apiMs >= 0 && apiMs <= 1000);
  assert.ok(visibleMs <= 2000);
  const image = card.locator('img');
  assert.equal(await image.getAttribute('src'), '/storefronts/food.svg');
  await image.evaluate(element => element.decode());
  assert.deepEqual(searches(), [filters + '&openNow=true']);

  await page.getByRole('button', { name: 'תצוגה חסכונית' }).click();
  const table = page.getByRole('table');
  const listing = table.getByRole('row').filter({ hasText: 'מאפיית Atlas' });
  await listing.waitFor();
  assert.deepEqual(await table.getByRole('columnheader').allTextContents(), ['עסק', 'קטגוריה', 'מצב', 'מיקום', 'פעולה']);
  assert.equal(await page.locator('img').count(), 0);
  assert.equal(await city.inputValue(), 'bnei-brak');
  assert.equal(await category.getAttribute('aria-pressed'), 'true');
  assert.equal(await keyword.inputValue(), 'Atlas');
  assert.equal(await openNow.isChecked(), true);
  assert.deepEqual(searches(), [filters + '&openNow=true']);

  const unfiltered = page.waitForResponse(origin + filters);
  await openNow.uncheck();
  const second = await unfiltered;
  assert.equal(second.status(), 200);
  assert.deepEqual((await second.json()).results.map(result => result.id), ['atlas-bakery']);
  await listing.waitFor();
  const tel = await listing.getByRole('link').getAttribute('href');
  assert.equal(tel, 'tel:+15550100101');
  assert.deepEqual(searches(), [filters + '&openNow=true', filters]);
  assert.ok(requests.every(url => url.origin === origin));
  assert.ok(responses.every(([status, url]) => status < 400 && url.origin === origin));
  assert.deepEqual(failed, []);
  console.log(JSON.stringify({
    version: browser.version(), viewport, origin, apiMs, visibleMs, tel,
    requests: requests.map(url => url.pathname + url.search),
    responses: responses.map(([status, url]) => [status, url.pathname + url.search]),
    failed,
  }));
} finally {
  await browser?.close();
  if (server.pid && server.exitCode === null) {
    server.kill();
    await once(server, 'exit');
  }
}
JS
```

</details>
