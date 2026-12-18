import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const pagePath = fileURLToPath(new URL('../src/pages/Listing.tsx', import.meta.url));
const id = 'reg-0123456789abcdef';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const detail = {
  id, name: 'מאפיית דוגמה', category: 'food', cityName: 'בני ברק', neighborhood: 'מרכז', phone: '+972501230001',
  status: 'open', hours: { opens: '08:00', closes: '22:00', fridayClosingAvailable: true },
  schedule: [7, 1, 2, 3, 4, 5].map(day => ({ day, opens: '08:00', closes: '22:00' })),
  fridayOffsetMinutes: 40, imageUrl: `/api/listings/${id}/image`,
};

async function openListing(t, { detail: body = detail, status = 200, abort = false } = {}) {
  assert.ok(existsSync(pagePath), 'module exists');
  const cacheDir = await mkdtemp(fileURLToPath(new URL('../../node_modules/.vite-listing-', import.meta.url)));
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
  const requests = [];
  page.on('request', request => requests.push(request));
  const calls = [];
  await page.route(`**/api/listings/${id}`, route => {
    calls.push(route.request());
    if (abort) return route.abort();
    return route.fulfill(status === 200 ? { json: body } : { status, json: { error: 'not_found' } });
  });
  await page.route(`**/api/listings/${id}/image`, route => route.fulfill({ contentType: 'image/png', body: png }));
  await page.goto(origin + 'listing/' + id);
  return { origin, page, requests, calls };
}

test('listing page renders the full approved listing in RTL with a tel link', async (t) => {
  const { page, calls } = await openListing(t);
  await page.getByRole('heading', { name: detail.name }).waitFor();
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.ok(await page.evaluate(() => Boolean(document.querySelector('#root [dir="rtl"]'))), 'page root is RTL');
  assert.equal(await page.getByRole('link', { name: 'חיוג' }).getAttribute('href'), 'tel:+972501230001');
  await page.getByText('אוכל', { exact: true }).waitFor();
  await page.locator('bdi').filter({ hasText: /^מרכז$/ }).waitFor();
  await page.locator('bdi').filter({ hasText: /^בני ברק$/ }).waitFor();
  await page.getByText('פתוח', { exact: true }).waitFor();
  assert.equal(await page.locator('bdi[dir="ltr"]').filter({ hasText: '08:00–22:00' }).count(), 1);
  const image = page.getByRole('img', { name: 'תמונת העסק' });
  await image.waitFor();
  await image.evaluate(el => el.complete && el.naturalWidth > 0 ? true : new Promise(done => { el.onload = () => done(true); }));
  assert.equal(calls.length, 1, 'the listing is fetched once');
});

test('listing page shows the weekly schedule and the per-business Erev Shabbat offset', async (t) => {
  const { page } = await openListing(t);
  const table = page.getByRole('table', { name: 'שעות פעילות' });
  await table.waitFor();
  const rows = await table.locator('tbody tr').allTextContents();
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.map(row => row.split(/\d/)[0].trim()),
    ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי']);
  assert.ok(rows.every(row => row.includes('08:00') && row.includes('22:00')));
  await page.getByText('סגירה בערב שבת 40 דקות לפני השקיעה').waitFor();
});

test('listing page shows static hours without an error when Friday closing is unavailable', async (t) => {
  const { page } = await openListing(t, {
    detail: { ...detail, hours: { opens: '08:00', closes: '22:00', fridayClosingAvailable: false } },
  });
  await page.getByRole('heading', { name: detail.name }).waitFor();
  await page.getByText('שעת סגירת שישי לא זמינה').waitFor();
  assert.equal(await page.locator('bdi[dir="ltr"]').filter({ hasText: '08:00–22:00' }).count(), 1);
  assert.equal(await page.getByRole('alert').count(), 0);
  const closed = await openListing(t, {
    detail: { ...detail, status: 'closed', hours: { opens: null, closes: null, fridayClosingAvailable: null } },
  });
  await closed.page.getByText('סגור היום').waitFor();
});

test('listing page shows the Hebrew not found message for a 404', async (t) => {
  const { page } = await openListing(t, { status: 404 });
  await page.getByText('העסק לא נמצא').waitFor();
  assert.equal(await page.getByRole('img', { name: 'תמונת העסק' }).count(), 0);
});

test('listing page shows a retryable Hebrew error when the request fails', async (t) => {
  const { page, calls } = await openListing(t, { abort: true });
  await page.getByRole('alert').filter({ hasText: 'לא הצלחנו לטעון את העסק. נסו שוב' }).waitFor();
  await page.unroute(`**/api/listings/${id}`);
  await page.route(`**/api/listings/${id}`, route => route.fulfill({ json: detail }));
  await page.getByRole('button', { name: 'ניסיון חוזר' }).click();
  await page.getByRole('heading', { name: detail.name }).waitFor();
  assert.equal(calls.length, 1);
  assert.equal(await page.getByRole('alert').count(), 0);
});

test('listing page makes only same origin requests', async (t) => {
  const { origin, page, requests } = await openListing(t);
  await page.getByRole('img', { name: 'תמונת העסק' }).waitFor();
  await page.getByRole('heading', { name: detail.name }).waitFor();
  const foreign = requests.filter(request => !request.url().startsWith(origin) && !request.url().startsWith('data:'));
  assert.deepEqual(foreign.map(request => request.url()), []);
  assert.ok(requests.some(request => request.url() === `${origin}api/listings/${id}`));
});

test('listing page is RTL at 320px with 44px targets and logical properties only', async (t) => {
  const { page } = await openListing(t);
  await page.getByRole('heading', { name: detail.name }).waitFor();
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await page.locator('main').first().getAttribute('dir'), 'rtl');
  const small = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea, button, a[href]')]
    .map(el => ({ tag: el.tagName, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
    .filter(box => box.w < 44 || box.h < 44));
  assert.deepEqual(small, []);
  assert.ok(await page.locator('body').evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 320));
  const link = page.getByRole('link', { name: 'חיוג' });
  await link.focus();
  assert.equal(await link.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
  const physical = /(?:^|[;{\s])(?:left|right|margin-left|margin-right|padding-left|padding-right|border-left[\w-]*|border-right[\w-]*|border-(?:top|bottom)-(?:left|right)-radius)\s*:|(?:text-align|float|clear)\s*:\s*(?:left|right)\b/i;
  const found = await page.evaluate(source => {
    const regex = new RegExp(source, 'i');
    const bad = [];
    let count = 0;
    const visit = rules => {
      for (const rule of rules) {
        if (rule.cssRules && !rule.selectorText) visit(rule.cssRules);
        else if (rule.selectorText?.includes('lm-')) {
          count += 1;
          if (regex.test(rule.cssText)) bad.push(rule.cssText);
        }
      }
    };
    for (const sheet of document.styleSheets) visit(sheet.cssRules);
    return { bad, count };
  }, physical.source);
  assert.ok(found.count > 0, 'lm- rules exist');
  assert.deepEqual(found.bad, []);
});
