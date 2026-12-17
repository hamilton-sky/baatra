import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

async function openBrowser(t) {
  const cacheDir = await mkdtemp(fileURLToPath(new URL('../../node_modules/.vite-results-', import.meta.url)));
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
  return { origin, page: await browser.newPage() };
}

const bakery = {
  id: 'atlas', name: 'מאפיית Atlas', category: 'food', neighborhood: 'מרכז', cityName: 'בני ברק',
  phone: '+15550100101', illustration: 'food', status: 'open',
  hours: { opens: '08:00', closes: '22:00', fridayClosingAvailable: null },
};
const studio = {
  ...bakery, id: 'studio', name: 'סטודיו כפתור', category: 'fashion', illustration: 'fashion',
  phone: '+15550100102', status: 'closed',
};

test('visual and economic results preserve filter state and stay usable by keyboard at phone width', async (t) => {
  const { origin, page } = await openBrowser(t);
  const freshResult = {
    ...bakery, id: 'cafe', name: 'קפה חדש', phone: '+15550100104', illustration: 'education',
  };
  const searches = [];
  const images = [];
  page.on('request', request => {
    if (request.resourceType() === 'image') images.push(request.url());
  });
  await page.route('**/api/cities', route => route.fulfill({ json: { cities: [{ id: 'bnei-brak', name: 'בני ברק' }] } }));
  await page.route('**/api/search?*', route => {
    const query = new URL(route.request().url()).searchParams;
    searches.push(query);
    let results = [bakery, studio, { ...bakery, id: 'bakery-2', name: 'מעדניית צהריים', phone: '+15550100103' }];
    if (query.get('q') === 'Atlas') results = [bakery];
    if (query.get('q') === 'קפה') results = [freshResult];
    return route.fulfill({ json: { results } });
  });

  await page.setViewportSize({ width: 900, height: 1000 });
  await page.goto(origin);
  const city = page.getByRole('combobox', { name: 'העיר שלי' });
  await city.selectOption('bnei-brak');
  await page.getByRole('status').getByText('3 עסקים נמצאו').waitFor();
  const toggle = page.getByRole('button', { name: 'תצוגה חסכונית' });
  assert.equal(await toggle.count(), 1, 'the settled search exposes the economic view toggle');

  const calls = page.locator('a[href^="tel:"]');
  const boxes = await Promise.all((await page.locator('article').all()).map(card => card.boundingBox()));
  assert.equal(boxes.length, 3);
  assert.ok(boxes[0].x > boxes[1].x);
  assert.notEqual(boxes[0].height, boxes[1].height);
  assert.ok(boxes[2].y > boxes[0].y);
  await page.waitForFunction(() => [...document.images].every(image => image.naturalWidth > 0));
  assert.equal(images.length, 2);
  await toggle.focus();
  assert.equal(await toggle.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
  for (const result of [bakery, studio, { phone: '+15550100103' }]) {
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('href'), 'tel:' + result.phone);
  }

  const hero = page.getByRole('region', { name: 'העסקים הטובים קרובים לבית.' });
  const heroHeights = [];
  for (const width of [800, 560, 320]) {
    await page.setViewportSize({ width, height: 800 });
    heroHeights.push((await hero.boundingBox()).height);
  }
  const food = page.getByRole('button', { name: 'אוכל', exact: true });
  const openNow = page.getByRole('checkbox', { name: 'פתוח עכשיו' });
  await food.click();
  await Promise.all([page.waitForResponse(response => response.url().includes('openNow=true')), openNow.check()]);
  const keyword = page.getByRole('textbox', { name: 'חיפוש' });
  await keyword.fill('Atlas');
  await page.waitForFunction(() => document.querySelectorAll('article').length === 1);
  assert.equal(await calls.count(), 1);
  assert.deepEqual(Object.fromEntries(searches.at(-1)), { city: 'bnei-brak', category: 'food', q: 'Atlas', openNow: 'true' });
  const beforeToggle = searches.length;
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  const table = page.getByRole('table');
  await table.waitFor();
  assert.equal(searches.length, beforeToggle);
  assert.equal(await city.inputValue(), 'bnei-brak');
  assert.equal(await food.getAttribute('aria-pressed'), 'true');
  assert.ok(await openNow.isChecked());
  assert.equal(await keyword.inputValue(), 'Atlas');
  assert.deepEqual(await table.getByRole('columnheader').allTextContents(), ['עסק', 'קטגוריה', 'מצב', 'מיקום', 'פעולה']);
  assert.deepEqual(await table.locator('th').evaluateAll(headers => headers.map(header => header.scope)), Array(5).fill('col'));
  assert.equal(await table.evaluate(el => getComputedStyle(el).direction), 'rtl');
  const box = await table.boundingBox();
  assert.equal(box.x, 8);
  assert.ok(box.x + box.width <= 312);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '16px');
  const callBox = await calls.first().boundingBox();
  assert.ok(callBox.width >= 44 && callBox.height >= 44);
  assert.equal(await calls.first().getAttribute('href'), 'tel:' + bakery.phone);
  const categoryHeaderLines = await table.getByRole('columnheader', { name: 'קטגוריה' }).evaluate(header => {
    const range = document.createRange();
    range.selectNodeContents(header);
    return new Set(Array.from(range.getClientRects(), rect => rect.top)).size;
  });

  const beforeImages = images.length;
  assert.ok(images.every(url => !url.endsWith('/storefronts/education.svg')));
  await keyword.fill('קפה');
  await table.getByText(freshResult.name, { exact: true }).waitFor();
  assert.equal(await calls.count(), 1);
  assert.equal(searches.length, beforeToggle + 1);
  assert.deepEqual(Object.fromEntries(searches.at(-1)), { city: 'bnei-brak', category: 'food', q: 'קפה', openNow: 'true' });
  assert.equal(await page.locator('main img').count(), 0);
  assert.equal(images.length, beforeImages);
  assert.equal(await page.getByRole('status').textContent(), 'נמצא עסק אחד');
  assert.deepEqual(
    { compactHero: heroHeights.map(height => height < 320), categoryHeaderLines },
    { compactHero: [true, true, true], categoryHeaderLines: 1 },
    `hero heights at 800px, 560px and 320px: ${heroHeights.join(', ')}; category heading at 320px`,
  );
});
