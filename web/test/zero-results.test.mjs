import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const TOKEN = 'k7Qp2vXw9sLm4Zt8Rb3Yc6Nd1Hf5Jg0A';
const title = 'חיפושים ללא תוצאות';
const empty = 'אין עדיין חיפושים ללא תוצאות';
const loadFailed = 'לא הצלחנו לטעון את הנתונים. נסו שוב';
const unauthorized = 'יש להזין קוד גישה';
const forbidden = 'אין הרשאה';

const items = [
  { category: 'fashion', city: 'jerusalem', cityName: 'ירושלים', count: 12 },
  { category: null, city: 'bnei-brak', cityName: 'בני ברק', count: 7 },
  { category: 'home-services', city: 'jerusalem', cityName: 'ירושלים', count: 7 },
  { category: 'education', city: 'closed-city', cityName: 'closed-city', count: 3 },
  { category: null, city: 'jerusalem', cityName: 'ירושלים', count: 1 },
];
const shown = [
  ['אופנה', 'ירושלים', '12'], ['ללא קטגוריה', 'בני ברק', '7'], ['בית', 'ירושלים', '7'],
  ['חינוך', 'closed-city', '3'], ['ללא קטגוריה', 'ירושלים', '1'],
];

/** Opens the page with a stand in for the route: 401 without a code, 403 for a wrong one, else `answer`. */
async function openPage(t, answer = { json: { items } }) {
  const cacheDir = await mkdtemp(fileURLToPath(new URL('../../node_modules/.vite-zero-results-', import.meta.url)));
  let vite;
  t.after(async () => {
    try {
      await vite?.close();
    } finally {
      await rm(cacheDir, { recursive: true, force: true });
    }
  });
  vite = await createServer({
    cacheDir,
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  });
  await vite.listen();
  const origin = vite.resolvedUrls.local[0];
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  const calls = [];
  await page.route('**/api/**', route => {
    const request = route.request();
    const header = request.headers().authorization;
    calls.push(new URL(request.url()).pathname);
    if (!header || header === 'Bearer expired') return route.fulfill({ status: 401, json: { error: 'unauthorized' } });
    if (header !== `Bearer ${TOKEN}`) return route.fulfill({ status: 403, json: { error: 'forbidden' } });
    return answer === 'broken' ? route.abort() : route.fulfill(answer);
  });
  await page.goto(origin + 'admin/zero-results');
  await page.getByLabel('קוד גישה', { exact: true }).waitFor({ timeout: 5000 });
  return { page, calls };
}

const signIn = async (page, token = TOKEN) => {
  await page.getByLabel('קוד גישה', { exact: true }).fill(token);
  await page.getByRole('button', { name: 'כניסה', exact: true }).click();
};
const visible = locator => locator.waitFor({ timeout: 5000 });
const rowsOf = page => page.locator('tbody tr').evaluateAll(rows => rows.map(row => [...row.cells].map(cell => cell.textContent)));

async function assertFits(page) {
  const small = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button, a[href]')]
    .map(el => ({ tag: el.tagName, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
    .filter(box => box.w < 44 || box.h < 44));
  assert.deepEqual(small, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), 'no sideways scroll');
}

test('zero-results page shows only the sign-in form without a valid code', async (t) => {
  const { page, calls } = await openPage(t);
  assert.deepEqual(calls, [], 'nothing is requested before signing in');
  await assertFits(page);
  for (const [token, message] of [['expired', unauthorized], ['not-an-admin', forbidden]]) {
    await signIn(page, token);
    await visible(page.getByRole('alert').filter({ hasText: message }));
    assert.equal(await page.getByLabel('קוד גישה', { exact: true }).count(), 1);
    assert.equal(await page.getByRole('heading', { name: title }).count(), 0);
    assert.equal(await page.getByRole('table').count(), 0);
    assert.equal(await page.evaluate(() => sessionStorage.length), 0, 'a refused code is removed');
  }
  assert.deepEqual(calls, ['/api/admin/zero-results', '/api/admin/zero-results']);
});

test('zero-results page lists the counts in the order of the server and filters by city at 320px', async (t) => {
  const { page, calls } = await openPage(t);
  await signIn(page);
  await visible(page.getByRole('heading', { name: title, level: 1, exact: true }));
  const table = page.getByRole('table', { name: title });
  await visible(table);
  assert.deepEqual(await table.getByRole('columnheader').allTextContents(), ['קטגוריה', 'עיר', 'מספר חיפושים']);
  assert.deepEqual(await rowsOf(page), shown);
  await assertFits(page);

  const filter = page.getByRole('combobox', { name: 'עיר', exact: true });
  assert.deepEqual(await filter.locator('option').allTextContents(), ['כל הערים', 'בני ברק', 'ירושלים', 'closed-city']);
  await filter.selectOption({ label: 'ירושלים' });
  assert.deepEqual(await rowsOf(page), shown.filter(([, city]) => city === 'ירושלים'));
  await assertFits(page);
  await filter.selectOption({ label: 'כל הערים' });
  assert.deepEqual(await rowsOf(page), shown);
  assert.equal(calls.length, 1, 'the filter sends no request');

  const unnamed = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button, a[href]')]
    .filter(el => !(el.labels?.length || el.textContent.trim())).length);
  assert.equal(unnamed, 0);
  assert.equal(await page.locator('main').getAttribute('dir'), 'rtl');
  await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), 'no sideways scroll with a doubled text size');
});

test('zero-results page says in Hebrew that nothing is stored yet', async (t) => {
  const { page } = await openPage(t, { json: { items: [] } });
  await signIn(page);
  await visible(page.getByText(empty, { exact: true }));
  await visible(page.getByRole('heading', { name: title }));
  for (const role of ['table', 'combobox', 'alert']) assert.equal(await page.getByRole(role).count(), 0, role);
});

for (const [name, answer] of [
  ['the server fails', { status: 503, json: { error: 'directory_unavailable' } }],
  ['the connection is lost', 'broken'],
  ['the answer has a wrong shape', { json: { items: [{ category: 'food', city: 'jerusalem', cityName: 'ירושלים' }] } }],
]) {
  test('zero-results page shows the Hebrew error when ' + name, async (t) => {
    const { page } = await openPage(t, answer);
    await signIn(page);
    await visible(page.getByRole('alert').filter({ hasText: loadFailed }));
    assert.equal(await page.getByRole('heading', { name: title }).count(), 1);
    assert.equal(await page.getByText(empty).count(), 0);
    for (const role of ['table', 'combobox']) assert.equal(await page.getByRole(role).count(), 0, role);
  });
}
