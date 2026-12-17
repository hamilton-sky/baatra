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
