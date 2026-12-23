import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const TOKEN = 'k7Qp2vXw9sLm4Zt8Rb3Yc6Nd1Hf5Jg0A';
const title = 'חיפושים ללא תוצאות';
const empty = 'עדיין אין חיפושים ללא תוצאות';
const unauthorized = 'יש להזין קוד גישה';
const forbidden = 'אין הרשאה';
const loadFailed = 'לא הצלחנו לטעון את הנתונים. נסו שוב';

const items = [
  { category: 'fashion', city: 'jerusalem', cityName: 'ירושלים', count: 12 },
  { category: null, city: 'bnei-brak', cityName: 'בני ברק', count: 7 },
  { category: 'home-services', city: 'jerusalem', cityName: 'ירושלים', count: 7 },
  { category: 'education', city: 'bnei-brak', cityName: 'בני ברק', count: 1 },
];
const rows = [
  ['אופנה', 'ירושלים', '12'], ['ללא קטגוריה', 'בני ברק', '7'], ['בית', 'ירושלים', '7'], ['חינוך', 'בני ברק', '1'],
];

/** Opens the page with a stand in for the admin route; `answer` is what a correct token gets. */
async function openPage(t, answer) {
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
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  const paths = [];
  await page.route('**/api/**', route => {
    const request = route.request();
    paths.push(new URL(request.url()).pathname);
    const header = request.headers().authorization;
    if (!header) return route.fulfill({ status: 401, json: { error: 'unauthorized' } });
    if (header !== `Bearer ${TOKEN}`) return route.fulfill({ status: 403, json: { error: 'forbidden' } });
    return route.fulfill(answer);
  });
  await page.goto(vite.resolvedUrls.local[0] + 'admin/zero-results');
  await page.getByLabel('קוד גישה', { exact: true }).waitFor();
  return { page, paths };
}

const signIn = async (page, token) => {
  await page.getByLabel('קוד גישה', { exact: true }).fill(token);
  await page.getByRole('button', { name: 'כניסה', exact: true }).click();
};
const shown = page => page.locator('tbody tr').evaluateAll(all => all.map(row => [...row.cells].map(cell => cell.textContent)));

async function measure(page) {
  const small = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button, a[href]')]
    .map(el => ({ tag: el.tagName, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
    .filter(box => box.w < 44 || box.h < 44));
  assert.deepEqual(small, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320), 'no sideways scroll');
}

test('zero results page shows the rows in server order and filters them by city', async (t) => {
  const { page, paths } = await openPage(t, { json: { items } });
  await measure(page);
  await signIn(page, TOKEN);
  await page.getByRole('table', { name: title }).waitFor();
  assert.deepEqual(await page.getByRole('columnheader').allTextContents(), ['קטגוריה', 'עיר', 'חיפושים']);
  assert.deepEqual(await shown(page), rows);
  await measure(page);

  const city = page.getByLabel('עיר', { exact: true });
  assert.deepEqual(await city.locator('option').allTextContents(), ['כל הערים', 'ירושלים', 'בני ברק']);
  await city.selectOption({ label: 'בני ברק' });
  assert.deepEqual(await shown(page), [rows[1], rows[3]]);
  await city.selectOption({ label: 'כל הערים' });
  assert.deepEqual(await shown(page), rows);
  assert.deepEqual([...new Set(paths)], ['/api/admin/zero-results'], 'the review queue is not loaded');
});

test('zero results page says so when there are no events', async (t) => {
  const { page } = await openPage(t, { json: { items: [] } });
  await signIn(page, TOKEN);
  await page.getByText(empty, { exact: true }).waitFor();
  assert.equal(await page.getByRole('table').count(), 0);
  await measure(page);
});

test('zero results page shows the Hebrew messages for a missing code, a wrong code and a failed load', async (t) => {
  const { page } = await openPage(t, { status: 503, json: { error: 'directory_unavailable' } });
  await page.getByRole('button', { name: 'כניסה', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: unauthorized }).waitFor();
  await signIn(page, 'not-an-admin');
  await page.getByRole('alert').filter({ hasText: forbidden }).waitFor();
  assert.equal(await page.getByRole('heading', { name: title }).count(), 0);
  await signIn(page, TOKEN);
  await page.getByRole('alert').filter({ hasText: loadFailed }).waitFor();
  assert.equal(await page.getByRole('table').count(), 0);
  assert.equal(await page.getByText(empty, { exact: true }).count(), 0);
});
