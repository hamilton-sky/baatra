import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');
const NOW = new Date('2026-06-10T09:00:00Z');
const SHABBAT = new Date('2026-06-13T09:00:00Z');
const TOKEN = 'admin-token-0123456789abcdef';
const OTHER_TOKEN = 'unlisted-token-fedcba9876543210';
const ADMINS = `reviewer-1:${createHash('sha256').update(TOKEN).digest('hex')}`;
/** The last commit before this table existed. */
const OLD_COMMIT = '62e0cb0';

type Row = Record<string, unknown>;
type Listing = {
  name: string; category: string; city: string; neighborhood: string; phone: string;
  submitterPhone: string; opens: string; closes: string; fridayOffsetMinutes: number;
};
type Registry = {
  close(): void;
  create(input: Listing, image: { type: 'image/png'; bytes: Buffer } | null, now: Date): string;
  approve(id: string, adminId: string, now: Date): string;
};
type RegistryClass = { open(file: string): Registry };
type App = { listen(port: number, host: string): Promise<unknown>; getUrl(): Promise<string>; close(): Promise<void> };

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'zero-results-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function start(t: TestContext, now = NOW) {
  const loader = src + 'directory-app.js';
  const { createDirectoryApp } = await import(loader) as { createDirectoryApp(options: object): Promise<App> };
  const dir = tempDir(t);
  const directoryFile = join(dir, 'directory.json');
  copyFileSync(fixture, directoryFile);
  const dbFile = join(dir, 'registry.sqlite');
  const app = await createDirectoryApp({
    directoryFile, dbFile, dispatchIntervalMs: 0, now: () => now, admins: ADMINS,
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  return {
    directoryFile,
    dbFile,
    search: (query: string) => fetch(origin + '/api/search?' + query),
    list: (token?: string) => fetch(origin + '/api/admin/zero-results',
      token === undefined ? {} : { headers: { Authorization: `Bearer ${token}` } }),
  };
}

function withDatabase<T>(file: string, use: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(file);
  try {
    return use(db);
  } finally {
    db.close();
  }
}

/** Plain objects, because node:sqlite answers rows without a prototype. */
function all(file: string, sql: string): Row[] {
  return withDatabase(file, db => db.prepare(sql).all().map(row => ({ ...row })));
}

const stored = (file: string) => all(file, 'SELECT category, city, searched_at FROM zero_result_searches ORDER BY id');

/** The schema and every row of every table. */
function dump(file: string): Record<string, Row[]> {
  const schema = all(file, 'SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY name');
  const tables = schema.filter(({ type }) => type === 'table').map(({ name }) => String(name));
  return { schema, ...Object.fromEntries(tables.map(name => [name, all(file, `SELECT * FROM ${name} ORDER BY 1`)])) };
}

test('zero-results: a search that finds nothing stores one row with category, city and time only', async (t) => {
  const { search, dbFile } = await start(t);
  const at = '2026-06-10T09:00:00.000Z';

  const fashion = await search('city=jerusalem&category=fashion');
  assert.equal(fashion.status, 200);
  assert.deepEqual(await fashion.json(), { results: [] });
  assert.deepEqual(stored(dbFile), [{ category: 'fashion', city: 'jerusalem', searched_at: at }]);

  const word = await search('city=jerusalem&q=zzz');
  assert.equal(word.status, 200);
  assert.deepEqual(await word.json(), { results: [] });
  assert.deepEqual(stored(dbFile).slice(1), [{ category: null, city: 'jerusalem', searched_at: at }]);

  assert.deepEqual(all(dbFile, 'PRAGMA table_info(zero_result_searches)').map(({ name }) => name),
    ['id', 'category', 'city', 'searched_at']);
});

test('zero-results: an "open now" search that finds nothing is stored too', async (t) => {
  const { search, dbFile } = await start(t, SHABBAT);
  const open = await (await search('city=bnei-brak&category=fashion')).json() as { results: { status: string }[] };
  assert.deepEqual(open.results.map(({ status }) => status), ['closed'], 'the shop exists and is closed on Shabbat');
  assert.deepEqual(stored(dbFile), []);

  assert.deepEqual(await (await search('city=bnei-brak&category=fashion&openNow=true')).json(), { results: [] });
  assert.deepEqual(stored(dbFile).map(({ category, city }) => [category, city]), [['fashion', 'bnei-brak']]);
});

test('zero-results: a search with a result, a wrong search and an unreadable directory store nothing', async (t) => {
  const { search, dbFile, directoryFile } = await start(t);
  for (const [query, status] of [
    ['city=jerusalem&category=food', 200], ['city=bnei-brak&q=Atlas', 200],
    ['city=jerusalem&category=unknown', 400], ['city=jerusalem&q=', 400], ['category=fashion', 400],
    ['city=unknown', 400], ['city=unknown&category=fashion', 400],
  ] as const) {
    assert.equal((await search(query)).status, status, query);
  }
  writeFileSync(directoryFile, '{');
  assert.equal((await search('city=jerusalem&category=fashion')).status, 503);
  assert.deepEqual(stored(dbFile), []);
});

test('zero-results: when storing fails the searcher still gets the answer and one warning is written', async (t) => {
  const { search, dbFile } = await start(t);
  withDatabase(dbFile, db => db.exec('DROP TABLE zero_result_searches'));
  const warn = t.mock.method(console, 'warn', () => {});

  const response = await search('city=jerusalem&category=fashion&q=Zanzibar');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { results: [] });
  assert.equal(warn.mock.callCount(), 1);
  const warning = warn.mock.calls[0]!.arguments.map(String).join(' ');
  assert.match(warning, /zero_result_searches/);
  assert.doesNotMatch(warning, /zanzibar/i);
});

test('zero-results: an admin gets the grouped counts, the highest first and equal counts by city and category', async (t) => {
  const { list, dbFile, directoryFile, search } = await start(t);
  const empty = await list(TOKEN);
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), { items: [] });

  // haifa was in the directory when these searches were made, and is not in it when the admin looks.
  const directory = JSON.parse(readFileSync(directoryFile, 'utf8')) as { cities: { id: string; name: string }[] };
  const haifa = { ...directory.cities[0], id: 'haifa', name: 'חיפה' };
  writeFileSync(directoryFile, JSON.stringify({ ...directory, cities: [...directory.cities, haifa] }));
  // The order here is neither the expected order nor its reverse.
  for (const [query, times] of [
    ['city=jerusalem&category=education', 2], ['city=haifa&category=food', 1], ['city=jerusalem&q=zzz', 2],
    ['city=bnei-brak&category=professionals', 2], ['city=haifa', 2], ['city=jerusalem&category=fashion', 3],
    ['city=bnei-brak&category=education', 2], ['city=bnei-brak&q=zzz', 2],
  ] as const) {
    for (let time = 0; time < times; time++) {
      assert.deepEqual(await (await search(query)).json(), { results: [] }, query);
    }
  }
  writeFileSync(directoryFile, JSON.stringify(directory));

  const response = await list(TOKEN);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    items: [
      { category: 'fashion', city: 'jerusalem', cityName: 'ירושלים', count: 3 },
      { category: null, city: 'bnei-brak', cityName: 'בני ברק', count: 2 },
      { category: 'education', city: 'bnei-brak', cityName: 'בני ברק', count: 2 },
      { category: 'professionals', city: 'bnei-brak', cityName: 'בני ברק', count: 2 },
      { category: null, city: 'haifa', cityName: 'haifa', count: 2 },
      { category: null, city: 'jerusalem', cityName: 'ירושלים', count: 2 },
      { category: 'education', city: 'jerusalem', cityName: 'ירושלים', count: 2 },
      { category: 'food', city: 'haifa', cityName: 'haifa', count: 1 },
    ],
  });
  assert.equal(stored(dbFile).length, 16, 'reading the list stores nothing');
});

test('zero-results: without a code the list answers 401 and with a wrong code 403, with the error only', async (t) => {
  const { list, search } = await start(t);
  await search('city=jerusalem&category=fashion');
  for (const [token, status, error] of [[undefined, 401, 'unauthorized'], [OTHER_TOKEN, 403, 'forbidden']] as const) {
    const response = await list(token);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error });
  }
});

/** Builds the server of a commit from before this change, inside node_modules so that it finds its packages. */
function buildOldServer(t: TestContext): string {
  const dir = mkdtempSync(resolve('node_modules/.zero-results-old-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const archive = join(dir, 'old.tar');
  execFileSync('git', ['archive', '--output', archive, OLD_COMMIT, 'package.json', 'shared', 'server/src',
    'server/data', 'server/tsconfig.json']);
  execFileSync('tar', ['-xf', archive, '-C', dir]);
  execFileSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '-p', join(dir, 'server/tsconfig.json')]);
  return join(dir, 'server/dist/server/src/');
}

async function startOldServer(t: TestContext, old: string, dbFile: string): Promise<string> {
  const env: NodeJS.ProcessEnv = { ...process.env, PORT: '0', DIRECTORY_FILE: fixture, DIRECTORY_DB_FILE: dbFile };
  const child = spawn(process.execPath, [old + 'main.js'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = once(child, 'exit');
  t.after(async () => {
    child.kill();
    await exited;
  });
  return new Promise((done, fail) => {
    let output = '';
    child.stdout.on('data', chunk => {
      output += String(chunk);
      const url = /http:\/\/\S+/.exec(output);
      if (url) done(url[0]);
    });
    void exited.then(([code]) => fail(new Error(`the old server exited ${String(code)}: ${output}`)));
  });
}

test('zero-results: a database file from before this change keeps its rows, and the old code still opens it', async (t) => {
  const old = buildOldServer(t);
  const oldLoader = old + 'moderation/registry.js';
  const { Registry: OldRegistry } = await import(oldLoader) as { Registry: RegistryClass };
  const newLoader = src + 'moderation/registry.js';
  const { Registry: NewRegistry } = await import(newLoader) as { Registry: RegistryClass };
  const dbFile = join(tempDir(t), 'registry.sqlite');
  const listing: Listing = {
    name: 'מאפיית הבדיקה', category: 'education', city: 'jerusalem', neighborhood: 'מרכז', phone: '+972501234567',
    submitterPhone: '+972501234568', opens: '08:00', closes: '20:00', fridayOffsetMinutes: 90,
  };

  const before = OldRegistry.open(dbFile);
  before.create({ ...listing, name: 'ממתין' }, null, NOW);
  const approved = before.create(listing, { type: 'image/png', bytes: Buffer.from([1, 2, 3, 4]) }, NOW);
  before.approve(approved, 'reviewer-1', NOW);
  before.close();
  const { schema: oldSchema, schema_migrations: oldVersions, ...oldRows } = dump(dbFile);
  assert.deepEqual(oldVersions?.map(({ version }) => version), [1]);
  assert.equal(oldRows.listings?.length, 2);
  assert.equal(oldRows.listing_images?.length, 1);

  NewRegistry.open(dbFile).close();
  const opened = dump(dbFile);
  const { schema, schema_migrations: versions, zero_result_searches: searches, resubmit_links: links, ...rows } = opened;
  assert.deepEqual(rows, oldRows);
  assert.deepEqual(searches, []);
  assert.deepEqual(links, []);
  assert.deepEqual(versions?.map(({ version }) => version), [1, 2, 3]);
  assert.deepEqual(versions?.[0], oldVersions?.[0]);
  assert.deepEqual(schema?.filter(({ tbl_name }) => tbl_name !== 'zero_result_searches' && tbl_name !== 'resubmit_links'), oldSchema);

  NewRegistry.open(dbFile).close();
  assert.deepEqual(dump(dbFile), opened, 'a second start changes nothing');

  // The way back: the new code has stored a search, and then the old code is started again.
  withDatabase(dbFile, db => db.exec(
    "INSERT INTO zero_result_searches (category, city, searched_at) VALUES ('fashion', 'jerusalem', '2026-06-10T09:00:00.000Z')",
  ));
  const origin = await startOldServer(t, old, dbFile);
  const response = await fetch(origin + '/api/search?city=jerusalem&category=education');
  assert.equal(response.status, 200);
  const { results } = await response.json() as { results: { id: string }[] };
  assert.deepEqual(results.map(({ id }) => id), [approved]);
  assert.equal(stored(dbFile).length, 1, 'the old code leaves the new table alone');
});
