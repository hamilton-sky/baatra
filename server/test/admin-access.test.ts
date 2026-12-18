import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');
const NOW = new Date('2026-06-10T09:00:00Z');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const TOKEN = 'admin-token-0123456789abcdef';
const OTHER_TOKEN = 'unlisted-token-fedcba9876543210';
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const DIGEST = sha256(TOKEN);
const ADMINS = `reviewer-1:${DIGEST}`;

type Fields = {
  name: string; category: string; city: string; neighborhood: string; phone: string;
  submitterPhone: string; opens: string; closes: string; fridayOffsetMinutes: number;
};
type Registry = {
  create(input: Fields, image: { type: 'image/png'; bytes: Buffer } | null, now: Date): string;
  approve(id: string, adminId: string, now: Date): string;
  reject(id: string, reason: string, adminId: string, now: Date): string;
};
type ParseAdmins = (text: string | undefined) => { id: string }[];

const base: Fields = {
  name: 'מאפיית הבדיקה', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז', phone: '+972501234567',
  submitterPhone: '+972501234568', opens: '08:00', closes: '20:00', fridayOffsetMinutes: 90,
};

async function start(t: TestContext, admins: string | null = ADMINS) {
  assert.ok(existsSync(src + 'moderation/admin.controller.js'), 'module exists');
  const loader = src + 'directory-app.js';
  const { createDirectoryApp } = await import(loader) as {
    createDirectoryApp(options: object): Promise<{ listen(port: number, host: string): Promise<unknown>;
      getUrl(): Promise<string>; close(): Promise<void>; get(token: unknown): unknown }>;
  };
  const registryLoader = src + 'moderation/registry.js';
  const { Registry: RegistryClass } = await import(registryLoader) as { Registry: unknown };
  const dir = mkdtempSync(join(tmpdir(), 'admin-access-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  // Everything the server writes while the test runs, to prove no secret reaches it.
  let output = '';
  const originals = { out: process.stdout.write, err: process.stderr.write };
  for (const stream of [process.stdout, process.stderr]) {
    const original = stream.write.bind(stream) as (chunk: unknown, ...rest: unknown[]) => boolean;
    stream.write = ((chunk: unknown, ...rest: unknown[]) => {
      output += String(chunk);
      return original(chunk, ...rest);
    }) as typeof stream.write;
  }
  t.after(() => {
    process.stdout.write = originals.out;
    process.stderr.write = originals.err;
  });

  const app = await createDirectoryApp({
    directoryFile: fixture, dbFile: join(dir, 'registry.sqlite'), dispatchIntervalMs: 0,
    now: () => NOW, admins: admins ?? undefined,
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  const registry = app.get(RegistryClass) as Registry;
  const add = (state: 'pending' | 'approved' | 'rejected', fields: Partial<Fields> = {}, image: Buffer | null = null,
    at: Date = NOW) => {
    const id = registry.create({ ...base, ...fields }, image ? { type: 'image/png', bytes: image } : null, at);
    if (state === 'approved') registry.approve(id, 'admin', NOW);
    if (state === 'rejected') registry.reject(id, 'לא מתאים', 'admin', NOW);
    return id;
  };
  const bodies: string[] = [];
  const call = async (path: string, token?: string, scheme = 'Bearer') => {
    const response = await fetch(origin + path, token === undefined ? {} : { headers: { Authorization: `${scheme} ${token}` } });
    const bytes = Buffer.from(await response.arrayBuffer());
    bodies.push(bytes.toString('latin1'));
    return { response, bytes, json: () => JSON.parse(bytes.toString('utf8')) as unknown };
  };
  return { add, call, bodies, output: () => output, origin };
}

test('admin routes answer 401 without a bearer header and 403 for an unlisted token with no listing data', async (t) => {
  const { add, call } = await start(t);
  const id = add('pending', {}, PNG);
  for (const path of ['/api/admin/review', `/api/admin/listings/${id}`, `/api/admin/listings/${id}/image`]) {
    for (const attempt of [call(path), call(path, TOKEN, 'Basic')]) {
      const { response, bytes } = await attempt;
      assert.equal(response.status, 401, path);
      assert.equal(response.headers.get('www-authenticate'), 'Bearer');
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(JSON.parse(bytes.toString()), { error: 'unauthorized' });
    }
    const { response, bytes } = await call(path, OTHER_TOKEN);
    assert.equal(response.status, 403, path);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(JSON.parse(bytes.toString()), { error: 'forbidden' });
    assert.ok(!bytes.toString().includes(id));
  }
  const allowed = await call('/api/admin/review', TOKEN);
  assert.equal(allowed.response.status, 200);
  assert.equal(allowed.response.headers.get('cache-control'), 'no-store');
});

test('admin routes deny everyone when BAATRA_ADMINS is unset', async (t) => {
  for (const admins of [null, '']) {
    const { call } = await start(t, admins);
    assert.equal((await call('/api/admin/review')).response.status, 401);
    for (const token of [TOKEN, OTHER_TOKEN]) {
      const { response, json } = await call('/api/admin/review', token);
      assert.equal(response.status, 403);
      assert.deepEqual(json(), { error: 'forbidden' });
    }
  }
});

test('parseAdmins rejects malformed and duplicated entries naming the position and no digest', async () => {
  const loader = src + 'moderation/admin.config.js';
  assert.ok(existsSync(loader), 'module exists');
  const { parseAdmins } = await import(loader) as { parseAdmins: ParseAdmins };
  const other = sha256('other');

  assert.deepEqual(parseAdmins(undefined), []);
  assert.deepEqual(parseAdmins(''), []);
  assert.deepEqual(parseAdmins(`a-1:${DIGEST},b2:${other}`).map(({ id }) => id), ['a-1', 'b2']);

  for (const [text, position] of [
    ['no-colon-here', 1],
    [`a:${DIGEST},B:${other}`, 2],
    [`a:${DIGEST},b:${other.slice(1)}`, 2],
    [`a:${DIGEST.toUpperCase()}`, 1],
    [`a:${DIGEST},`, 2],
    [`a:${DIGEST},a:${other}`, 2],
    [`a:${DIGEST},b:${DIGEST}`, 2],
    [`a:${DIGEST},b:${other},c:${other.slice(0, 63)}x`, 3],
  ] as const) {
    assert.throws(() => parseAdmins(text), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, new RegExp(`\\b${position}\\b`), text);
      assert.ok(!error.message.includes(DIGEST) && !error.message.includes(other) &&
        !error.message.includes(DIGEST.toUpperCase()), 'message prints a digest');
      return true;
    }, text);
  }
});

test('malformed BAATRA_ADMINS stops startup without printing secrets', async () => {
  const config = src + 'moderation/admin.config.js';
  assert.ok(existsSync(config), 'module exists');
  const dir = await mkdtemp(join(tmpdir(), 'admin-startup-'));
  try {
    await copyFile(fixture, join(dir, 'directory.json'));
    for (const admins of [`reviewer:${DIGEST},reviewer:${DIGEST}`, `reviewer:${DIGEST}${TOKEN}`, `${TOKEN}`]) {
      const env = { ...process.env, PORT: '0', DIRECTORY_FILE: join(dir, 'directory.json'), BAATRA_ADMINS: admins };
      delete (env as NodeJS.ProcessEnv).DIRECTORY_DB_FILE;
      const child = spawn(process.execPath, ['server/dist/server/src/main.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output += String(chunk); });
      const exited = new Promise<number | null>((done) => child.once('exit', (code) => done(code)));
      const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
      const code = await Promise.race([
        exited,
        new Promise<'listening'>((done) => {
          const poll = setInterval(() => {
            if (/http:\/\/127\.0\.0\.1:[1-9]\d*/.test(output)) { clearInterval(poll); done('listening'); }
          }, 20);
          void exited.then(() => clearInterval(poll));
        }),
      ]);
      clearTimeout(timer);
      if (code === 'listening') { child.kill('SIGKILL'); await exited; }
      assert.notEqual(code, 'listening', 'the server listened');
      assert.ok(code !== null && code !== 0, `exit code ${String(code)}`);
      assert.doesNotMatch(output, /http:\/\/127\.0\.0\.1:[1-9]\d*/);
      assert.ok(!output.includes(DIGEST) && !output.includes(TOKEN), 'output prints a secret');
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('admin queue lists pending listings oldest first and omits other statuses', async (t) => {
  const { add, call, origin } = await start(t);
  const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
  const late = add('pending', { name: 'late' }, null, at(10));
  const early = add('pending', { name: 'early', category: 'fashion' }, PNG, at(1));
  const tieA = add('pending', { name: 'tie a' }, null, at(5));
  const tieB = add('pending', { name: 'tie b' }, null, at(5));
  add('approved', {}, null, at(2));
  add('rejected', {}, null, at(3));
  const ties = [tieA, tieB].sort();

  const { response, json } = await call('/api/admin/review', TOKEN);
  assert.equal(response.status, 200);
  const { items } = json() as { items: Record<string, unknown>[] };
  assert.deepEqual(items.map((item) => item.id), [early, ...ties, late]);
  assert.deepEqual(Object.keys(items[0] ?? {}).sort(), ['category', 'cityName', 'createdAt', 'hasImage', 'id', 'name']);
  assert.equal(items[0]?.hasImage, true);
  assert.equal(items[0]?.category, 'fashion');
  assert.equal(items[0]?.createdAt, at(1).toISOString());
  assert.equal(items.at(-1)?.hasImage, false);
  const cities = await (await fetch(origin + '/api/cities')).json() as { cities: { id: string; name: string }[] };
  assert.equal(items[0]?.cityName, cities.cities.find(({ id }) => id === 'bnei-brak')?.name);
});

test('admin detail returns every submitted field and the image bytes', async (t) => {
  const { add, call } = await start(t);
  const id = add('pending', {}, PNG);
  const bare = add('pending');

  const detail = await call(`/api/admin/listings/${id}`, TOKEN);
  assert.equal(detail.response.status, 200);
  assert.equal(detail.response.headers.get('cache-control'), 'no-store');
  const listing = detail.json() as Record<string, unknown>;
  assert.deepEqual(listing, {
    id, name: base.name, category: 'food', cityName: listing.cityName, createdAt: NOW.toISOString(), hasImage: true,
    city: 'bnei-brak', neighborhood: base.neighborhood, phone: base.phone, submitterPhone: base.submitterPhone,
    opens: '08:00', closes: '20:00', fridayOffsetMinutes: 90, status: 'pending', rejectionReason: null,
    updatedAt: NOW.toISOString(), imageUrl: `/api/admin/listings/${id}/image`,
  });
  assert.equal(typeof listing.cityName, 'string');

  const image = await call(`/api/admin/listings/${id}/image`, TOKEN);
  assert.equal(image.response.status, 200);
  assert.equal(image.response.headers.get('content-type'), 'image/png');
  assert.equal(image.response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(image.response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(image.bytes, PNG);

  const plain = (await call(`/api/admin/listings/${bare}`, TOKEN).then(({ json }) => json())) as Record<string, unknown>;
  assert.equal(plain.imageUrl, null);
  assert.equal(plain.hasImage, false);
  assert.equal((await call(`/api/admin/listings/${bare}/image`, TOKEN)).response.status, 404);
});

test('admin detail and image answer for approved and rejected listings too', async (t) => {
  const { add, call } = await start(t);
  const approved = add('approved', {}, PNG);
  const rejected = add('rejected', {}, PNG);

  for (const [id, status, reason] of [[approved, 'approved', null], [rejected, 'rejected', 'לא מתאים']] as const) {
    const detail = await call(`/api/admin/listings/${id}`, TOKEN);
    assert.equal(detail.response.status, 200);
    const listing = detail.json() as Record<string, unknown>;
    assert.equal(listing.status, status);
    assert.equal(listing.rejectionReason, reason);
    assert.equal(listing.submitterPhone, base.submitterPhone);
    assert.equal(listing.imageUrl, `/api/admin/listings/${id}/image`);
    const image = await call(`/api/admin/listings/${id}/image`, TOKEN);
    assert.equal(image.response.status, 200);
    assert.deepEqual(image.bytes, PNG);
  }

  for (const path of ['/api/admin/listings/missing', '/api/admin/listings/missing/image', '/api/admin/listings/%00..%2F']) {
    const { response, json } = await call(path, TOKEN);
    assert.equal(response.status, 404, path);
    assert.deepEqual(json(), { error: 'not_found' });
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});

test('the token and its digest appear in no response body and in no captured server output', async (t) => {
  const { add, call, bodies, output } = await start(t);
  const id = add('pending', {}, PNG);
  await call('/api/admin/review');
  await call('/api/admin/review', OTHER_TOKEN);
  await call('/api/admin/review', TOKEN);
  await call(`/api/admin/listings/${id}`, TOKEN);
  await call(`/api/admin/listings/${id}/image`, OTHER_TOKEN);
  await call('/api/admin/listings/missing', TOKEN);
  assert.ok(bodies.length >= 6);
  for (const secret of [TOKEN, DIGEST, OTHER_TOKEN, sha256(OTHER_TOKEN)]) {
    assert.ok(bodies.every((body) => !body.includes(secret)), 'secret in a response body');
    assert.ok(!output().includes(secret), 'secret in server output');
  }
});

test('admin queue with 200 pending listings with images answers in under 3 seconds', async (t) => {
  const { add, call } = await start(t);
  const image = Buffer.concat([PNG, Buffer.alloc(64 * 1024, 7)]);
  for (let index = 0; index < 200; index++) {
    add('pending', { name: `listing ${index}` }, image, new Date(NOW.getTime() + index * 1000));
  }
  const started = performance.now();
  const { response, json } = await call('/api/admin/review', TOKEN);
  const elapsed = performance.now() - started;
  assert.equal(response.status, 200);
  assert.equal((json() as { items: unknown[] }).items.length, 200);
  assert.ok(elapsed < 3000, `queue took ${Math.round(elapsed)} ms`);
});
