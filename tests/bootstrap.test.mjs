import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { chromium } from 'playwright';

async function startApp(t) {
  const child = spawn(process.execPath, ['server/dist/server/src/main.js'], {
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(child, 'close');
  t.after(async () => {
    child.kill();
    await closed;
  });

  const lines = createInterface({ input: child.stdout });
  const timeout = setTimeout(() => {
    child.kill();
    lines.close();
  }, 10_000);
  try {
    for await (const line of lines) {
      if (/^http:\/\/127\.0\.0\.1:[1-9]\d*$/.test(line)) {
        return line;
      }
    }
    assert.fail('Nest did not announce a loopback URL');
  } finally {
    clearTimeout(timeout);
    lines.close();
  }
}

test('server bootstrap serves the built HTML and asset and preserves API 404s', async (t) => {
  const origin = await startApp(t);
  const document = await fetch(origin);
  assert.equal(document.status, 200);
  assert.match(document.headers.get('content-type'), /^text\/html/);
  const html = await document.text();
  assert.match(html, /<html lang="he" dir="rtl">/);

  const asset = html.match(/<script type="module"[^>]*src="(\/assets\/[^"]+\.js)"/);
  assert.ok(asset, 'HTML includes the built module');
  const script = await fetch(new URL(asset[1], origin));
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /javascript/);
  assert.ok((await script.text()).length > 0);

  const missing = await fetch(new URL('/api/bootstrap-missing', origin));
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get('content-type'), /^application\/json/);
});

test('web bootstrap renders the RTL page in Chromium on the server origin', async (t) => {
  const origin = await startApp(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  const document = await page.goto(origin);
  assert.equal(document.status(), 200);
  assert.equal(await page.locator('html').getAttribute('lang'), 'he');
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  await page.locator('#root > *').first().waitFor({ state: 'visible', timeout: 5_000 });
  assert.ok(requests.length > 1);
  assert.ok(requests.every((url) => new URL(url).origin === origin), requests.join('\n'));
});
