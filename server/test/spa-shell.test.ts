import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');

async function start(t: TestContext) {
  assert.ok(existsSync(src + 'directory-app.js'), 'module exists');
  const loader = src + 'directory-app.js';
  const { createDirectoryApp } = await import(loader) as {
    createDirectoryApp(options: object): Promise<{ listen(port: number, host: string): Promise<unknown>;
      getUrl(): Promise<string>; close(): Promise<void> }>;
  };
  const dir = mkdtempSync(join(tmpdir(), 'spa-shell-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = await createDirectoryApp({ directoryFile: fixture, dbFile: join(dir, 'registry.sqlite'), dispatchIntervalMs: 0 });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  return app.getUrl();
}

test('the shell is served for register, resubmit, admin and listing paths', async (t) => {
  const origin = await start(t);
  const home = await fetch(origin + '/');
  assert.equal(home.status, 200);
  const shell = await home.text();
  for (const path of ['/register', '/resubmit', '/admin', '/admin/review', '/listing/abc-123']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') ?? '', /^text\/html/, path);
    assert.equal(await response.text(), shell, path);
  }
});

test('unknown api paths and other paths keep their JSON 404', async (t) => {
  const origin = await start(t);
  const shell = await (await fetch(origin + '/')).text();
  const requests: [string, string][] = [
    ['GET', '/api/nothing-here'], ['GET', '/api/admin/nothing'], ['GET', '/nothing-here'],
    ['GET', '/listing/a/b'], ['GET', '/listing'], ['POST', '/register'],
  ];
  for (const [method, path] of requests) {
    const response = await fetch(origin + path, { method });
    assert.equal(response.status, 404, `${method} ${path}`);
    assert.match(response.headers.get('content-type') ?? '', /^application\/json/, `${method} ${path}`);
    assert.notEqual(await response.text(), shell, `${method} ${path}`);
  }
});
