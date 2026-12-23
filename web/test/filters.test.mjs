import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

async function openBrowser(t) {
  const vite = await createServer({
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  });
  t.after(() => vite.close());
  await vite.listen();
  const origin = vite.resolvedUrls.local[0];
  const browser = await chromium.launch();
  t.after(() => browser.close());
  return { origin, page: await browser.newPage() };
}

test('the rendered Hebrew directory has a city selector', async (t) => {
  const { origin, page } = await openBrowser(t);
  await page.route('**/api/cities', route => route.fulfill({ json: { cities: [] } }));
  assert.equal((await page.goto(origin)).status(), 200);
  const heading = page.getByText('באתרא', { exact: true });
  await heading.waitFor({ timeout: 5000 });
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await page.getByRole('combobox', { name: 'העיר שלי' }).count(), 1, 'city selector exists');
});

const cities = [{ id: 'bnei-brak', name: 'בני ברק' }, { id: 'jerusalem', name: 'ירושלים' }];
const result = name => ({ results: [{
  id: 'shop', name, category: 'food', neighborhood: 'מרכז', cityName: 'בני ברק',
  phone: '+15550100101', illustration: 'food', status: 'open',
  hours: { opens: '08:00', closes: '22:00', fridayClosingAvailable: null },
}] });
const visible = locator => locator.waitFor({ timeout: 5000 });

test('city gates search, restores a valid session choice and clears a stale one', async (t) => {
  const { origin, page } = await openBrowser(t);
  let available = cities;
  const searches = [];
  await page.route('**/api/cities', route => route.fulfill({ json: { cities: available } }));
  await page.route('**/api/search?*', route => {
    searches.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: result('עסק לדוגמה') });
  });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(origin);
  const city = page.getByRole('combobox', { name: 'העיר שלי' });
  await visible(city);
  await city.locator('option[value="bnei-brak"]').waitFor({ state: 'attached', timeout: 5000 });
  assert.equal(await city.inputValue(), '');
  assert.equal(searches.length, 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await city.selectOption('bnei-brak');
  await visible(page.getByText('עסק לדוגמה', { exact: true }));
  const food = page.getByRole('button', { name: 'אוכל', exact: true });
  await food.focus();
  assert.equal(await food.evaluate(el => el.matches(':focus-visible')), true);
  await page.keyboard.press('Space');
  await page.getByRole('textbox', { name: 'חיפוש' }).fill('Atlas');
  const request = page.waitForRequest(req => new URL(req.url()).searchParams.get('openNow') === 'true');
  await page.getByText('פתוח עכשיו', { exact: true }).click();
  await request;
  await visible(page.getByText('עסק לדוגמה', { exact: true }));
  assert.deepEqual(Object.fromEntries(searches.at(-1)), { city: 'bnei-brak', category: 'food', q: 'Atlas', openNow: 'true' });
  await page.reload();
  await visible(page.getByText('עסק לדוגמה', { exact: true }));
  assert.equal(await city.inputValue(), 'bnei-brak');
  available = cities.slice(1);
  await page.reload();
  await city.locator('option[value="jerusalem"]').waitFor({ state: 'attached', timeout: 5000 });
  assert.equal(await city.inputValue(), '');
  await visible(page.getByText('בחרו עיר כדי להתחיל בחיפוש', { exact: true }));
});

test('only the latest search renders and failures can retry with the same query', async (t) => {
  const { origin, page } = await openBrowser(t);
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const queries = [];
  let fail = true;
  await page.route('**/api/cities', route => route.fulfill({ json: { cities } }));
  await page.route('**/api/search?*', async route => {
    const params = new URL(route.request().url()).searchParams;
    queries.push(params.toString());
    switch (params.get('q')) {
      case 'old':
        await held;
        return route.fulfill({ json: result('תוצאה קודמת') });
      case 'new':
        return route.fulfill({ json: result('תוצאה חדשה') });
      case 'shape':
        return route.fulfill({ json: { results: [{}] } });
      case 'malformed':
        return route.fulfill({ body: '{', contentType: 'application/json' });
      case 'retry':
        if (fail) return route.fulfill({ status: 503 });
        return route.fulfill({ json: result('תוצאה חוזרת') });
      default:
        return route.fulfill({ json: { results: [] } });
    }
  });
  try {
    await page.goto(origin);
    await page.getByRole('combobox').selectOption('bnei-brak');
    const status = page.getByRole('status');
    const keyword = page.getByRole('textbox', { name: 'חיפוש' });
    await visible(status.getByText('לא נמצאו עסקים מתאימים'));
    const region = await status.elementHandle();
    const oldSent = page.waitForRequest(req => new URL(req.url()).searchParams.get('q') === 'old', { timeout: 5000 });
    await keyword.fill('old');
    await visible(status.getByText('מחפשים עסקים…'));
    await oldSent;
    await keyword.fill('new');
    await visible(page.getByText('תוצאה חדשה'));
    release();
    await page.waitForLoadState('networkidle', { timeout: 5000 });
    assert.equal(await page.getByText('תוצאה קודמת').count(), 0);
    for (const q of ['shape', 'malformed', 'retry']) {
      await keyword.fill(q);
      await visible(status.getByText('לא הצלחנו לטעון את התוצאות'));
      assert.equal(await status.evaluate((el, original) => el === original, region), true);
    }
    fail = false;
    const originalQuery = queries.at(-1);
    await page.getByRole('button', { name: 'ניסיון חוזר' }).click();
    await visible(page.getByText('תוצאה חוזרת'));
    assert.equal(queries.at(-1), originalQuery);
    assert.equal(await keyword.inputValue(), 'retry');
  } finally {
    release();
  }
});

for (const [description, input, expected] of [
  ['supplementary characters within the limit', '𐐀'.repeat(55), '𐐀'.repeat(55)],
  ['the trimmed 100-code-point limit', '  ' + '𐐀'.repeat(100) + 'x', '𐐀'.repeat(100)],
  ['embedded pasted controls', 'At\u0080las', 'Atlas'],
]) {
  test('keyword requests handle ' + description, async (t) => {
    const { origin, page } = await openBrowser(t);
    await page.route('**/api/cities', route => route.fulfill({ json: { cities } }));
    await page.route('**/api/search?*', route => route.fulfill({ json: { results: [] } }));
    await page.goto(origin);
    await page.getByRole('combobox').selectOption('bnei-brak');
    await visible(page.getByText('לא נמצאו עסקים מתאימים'));
    const keyword = page.getByRole('textbox', { name: 'חיפוש' });
    await keyword.focus();
    const request = page.waitForRequest(req => new URL(req.url()).searchParams.has('q'), { timeout: 5000 });
    await page.keyboard.insertText(input);
    assert.equal(new URL((await request).url()).searchParams.get('q'), expected);
    assert.equal((await keyword.inputValue()).trim(), expected);
  });
}

test('typing sends one search after the last letter, and every other choice searches at once', async (t) => {
  const { origin, page } = await openBrowser(t);
  const searches = [];
  await page.route('**/api/cities', route => route.fulfill({ json: { cities } }));
  await page.route('**/api/search?*', route => {
    searches.push(Object.fromEntries(new URL(route.request().url()).searchParams));
    return route.fulfill({ json: { results: [] } });
  });
  // Time in the page moves only when this test moves it, so a timer can't fire by itself.
  await page.clock.install({ time: new Date('2026-06-10T09:00:00Z') });
  await page.goto(origin);
  await page.getByRole('combobox', { name: 'העיר שלי' }).locator('option[value="bnei-brak"]').waitFor({ state: 'attached', timeout: 5000 });
  await page.clock.pauseAt(new Date('2026-06-10T10:00:00Z'));

  const keyword = page.getByRole('textbox', { name: 'חיפוש' });
  const type = async word => {
    for (const letter of word) {
      await keyword.pressSequentially(letter);
      await page.clock.runFor(150);
    }
  };
  /** The searches sent since the last call. The wait is real time, for a request that is still on its way. */
  const sent = async () => {
    await page.waitForTimeout(200);
    return searches.splice(0);
  };

  await page.getByRole('combobox', { name: 'העיר שלי' }).selectOption('bnei-brak');
  assert.deepEqual(await sent(), [{ city: 'bnei-brak' }], 'the city searches at once');

  await keyword.focus();
  await type('קייטרינג');
  assert.deepEqual(await sent(), [], 'nothing is sent while typing');
  await page.clock.runFor(300);
  assert.deepEqual(await sent(), [], '450 ms after the last letter it still waits');
  await page.clock.runFor(100);
  assert.deepEqual(await sent(), [{ city: 'bnei-brak', q: 'קייטרינג' }]);
  await page.clock.runFor(5000);
  assert.deepEqual(await sent(), [], 'the word is sent once');

  await keyword.clear();
  await type('צלם');
  await page.getByRole('button', { name: 'מקצוע', exact: true }).click();
  assert.deepEqual(await sent(), [{ city: 'bnei-brak', category: 'professionals', q: 'צלם' }], 'a category searches at once');
  await page.clock.runFor(5000);
  assert.deepEqual(await sent(), [], 'the word is not sent again');

  await keyword.clear();
  await type('נגר');
  await page.getByText('פתוח עכשיו', { exact: true }).click();
  assert.deepEqual(await sent(), [{ city: 'bnei-brak', category: 'professionals', q: 'נגר', openNow: 'true' }], '"open now" searches at once');
  await page.clock.runFor(5000);
  assert.deepEqual(await sent(), [], 'the word is not sent again');
});
