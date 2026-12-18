import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const apiPath = fileURLToPath(new URL('../src/register/register-api.ts', import.meta.url));
const cities = { cities: [{ id: 'bnei-brak', name: 'בני ברק' }, { id: 'jerusalem', name: 'ירושלים' }] };
const success = 'העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.';
const values = {
  'שם העסק': 'מאפיית דוגמה', 'שכונה': 'מרכז', 'טלפון העסק': '050-123-0001',
  'טלפון לעדכונים בוואטסאפ': '0501230002', 'שעת פתיחה': '08:00', 'שעת סגירה': '22:00',
};

test('the register form reads the 201 answer body so the response completes', async (t) => {
  assert.ok(existsSync(apiPath), 'module exists');
  const cacheDir = await mkdtemp(fileURLToPath(new URL('../../node_modules/.vite-regbody-', import.meta.url)));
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
  await page.route('**/api/cities', route => route.fulfill({ json: cities }));
  await page.route('**/api/listings', route => route.fulfill({
    status: 201, headers: { 'cache-control': 'no-store' }, json: { id: 'abc', status: 'pending' },
  }));
  await page.addInitScript(() => {
    const original = window.fetch;
    window.__responses = [];
    window.fetch = async (...args) => {
      const response = await original.apply(window, args);
      window.__responses.push({ url: response.url, method: args[1]?.method ?? 'GET', response });
      return response;
    };
  });
  await page.goto(origin + 'register');
  await page.getByRole('form', { name: 'רישום עסק' }).waitFor();
  await page.getByRole('combobox', { name: 'עיר', exact: true }).locator('option').nth(2).waitFor({ state: 'attached' });
  for (const [label, value] of Object.entries(values)) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel('עיר', { exact: true }).selectOption('bnei-brak');
  await page.getByRole('button', { name: 'שליחה לבדיקה' }).click();
  await page.getByRole('status').filter({ hasText: success }).waitFor();
  const used = await page.evaluate(() => window.__responses
    .filter(entry => entry.method === 'POST' && new URL(entry.url).pathname === '/api/listings')
    .map(entry => entry.response.bodyUsed));
  assert.deepEqual(used, [true]);
});
