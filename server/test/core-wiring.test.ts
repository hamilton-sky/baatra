import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');
const listing = {
  name: 'עסק בדיקה', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז',
  phone: '+972501234567', submitterPhone: '+972501234568', opens: '08:00', closes: '20:00',
  fridayOffsetMinutes: 60,
};

// The modules are loaded at run time so this file compiles before they exist.
async function load() {
  assert.ok(existsSync(src + 'moderation/core.module.js'), 'module exists');
  const app = await import(src + 'directory-app.js');
  const registry = await import(src + 'moderation/registry.js');
  return { createDirectoryApp: app.createDirectoryApp, Registry: registry.Registry };
}

function sqliteFilesIn(dir: string) {
  return readdirSync(dir).filter(name => /\.sqlite/.test(name));
}

test('server starts in memory without DIRECTORY_DB_FILE and writes no database file', async (t) => {
  assert.ok(existsSync(src + 'moderation/core.module.js'), 'module exists');
  const dir = mkdtempSync(join(tmpdir(), 'core-wiring-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'directory.json');
  copyFileSync(fixture, file);

  const env: NodeJS.ProcessEnv = { ...process.env, PORT: '0', DIRECTORY_FILE: file };
  delete env.DIRECTORY_DB_FILE;
  const child = spawn(process.execPath, [src + 'main.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => { child.kill(); });
  let stdout = '';
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  const origin = await new Promise<string>((done, fail) => {
    child.stdout.on('data', chunk => {
      stdout += chunk;
      const match = /http:\/\/\S+/.exec(stdout);
      if (match) done(match[0]);
    });
    child.once('exit', code => fail(new Error('server exited ' + code + ': ' + stderr)));
  });

  const response = await fetch(origin + '/api/cities');
  assert.equal(response.status, 200);
  assert.match(stderr, /in.memory/i);
  assert.deepEqual(sqliteFilesIn(dir), []);
  assert.deepEqual(sqliteFilesIn(resolve('server/data')), []);
});

test('createDirectoryApp opens the file named by dbFile and reopens it with the same rows', async (t) => {
  const { createDirectoryApp, Registry } = await load();
  const dir = mkdtempSync(join(tmpdir(), 'core-wiring-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbFile = join(dir, 'registry.sqlite');
  const options = { directoryFile: fixture, dbFile, dispatchIntervalMs: 0 };

  const first = await createDirectoryApp(options);
  await first.listen(0, '127.0.0.1');
  const id: string = first.get(Registry).create(listing, null, new Date('2026-01-01T00:00:00Z'));
  await first.close();
  assert.ok(existsSync(dbFile));

  const second = await createDirectoryApp(options);
  t.after(() => second.close());
  await second.listen(0, '127.0.0.1');
  const stored = second.get(Registry).get(id);
  assert.equal(stored?.name, listing.name);
  assert.equal(stored?.status, 'pending');
});

test('search reads the injected clock once per request with the registry wired in', async (t) => {
  const { createDirectoryApp, Registry } = await load();
  let clockReads = 0;
  const app = await createDirectoryApp({
    directoryFile: fixture, dispatchIntervalMs: 0,
    now: () => { clockReads++; return new Date('2026-06-10T09:00:00Z'); },
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  app.get(Registry).create(listing, null, new Date('2026-06-10T08:00:00Z'));

  const before = clockReads;
  const response = await fetch((await app.getUrl()) + '/api/search?city=bnei-brak');
  assert.equal(response.status, 200);
  assert.equal(clockReads - before, 1);
});
