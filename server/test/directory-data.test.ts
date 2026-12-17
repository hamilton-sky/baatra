import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { test, type TestContext } from 'node:test';

async function startApp(t: TestContext, directoryFile?: string) {
  const env = { ...process.env, PORT: '0' };
  delete (env as NodeJS.ProcessEnv).DIRECTORY_FILE;
  if (directoryFile) Object.assign(env, { DIRECTORY_FILE: directoryFile });
  const child = spawn(process.execPath, ['server/dist/server/src/main.js'], {
    env,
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
      if (/^http:\/\/127\.0\.0\.1:[1-9]\d*$/.test(line)) return line;
    }
    assert.fail('Nest did not announce a loopback URL');
  } finally {
    clearTimeout(timeout);
    lines.close();
  }
}

const cities = [
  { id: 'bnei-brak', name: 'בני ברק', latitude: 32.083, longitude: 34.834 },
  { id: 'jerusalem', name: 'ירושלים', latitude: 31.778, longitude: 35.235 },
];

test('cities expose the ordered public projection while the checked-in fixture stays private', async (t) => {
  const origin = await startApp(t);
  const response = await fetch(origin + '/api/cities');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { cities: cities.map(({ id, name }) => ({ id, name })) });

  for (const path of ['/server/data/directory.json', '/data/directory.json', '/directory.json', '/api/directory.json']) {
    const raw = await fetch(origin + path);
    assert.equal(raw.status, 404, path);
    assert.doesNotMatch(await raw.text(), /atlas-pending|\+15550100101|latitude/);
  }

  const rows = [
    ['atlas-bakery', 'מאפיית Atlas', 'bnei-brak', 'food', 'מרכז', 'approved', undefined],
    ['button-studio', 'סטודיו כפתור', 'bnei-brak', 'fashion', 'מערב', 'approved', 40],
    ['atlas-jerusalem', 'מאפיית Atlas ירושלים', 'jerusalem', 'food', 'מרכז', 'approved', 90],
    ['atlas-pending', 'מאפיית Atlas בהמתנה', 'bnei-brak', 'food', 'מרכז', 'pending', 60],
    ['atlas-rejected', 'מאפיית Atlas נדחתה', 'bnei-brak', 'food', 'מרכז', 'rejected', 60],
    ['noon-deli', 'מעדניית צהריים', 'bnei-brak', 'food', 'מזרח', 'approved', 40],
  ] as const;
  const listings = rows.map(([id, name, city, category, neighborhood, approval, offset], index) => ({
    id, name, city, category, neighborhood, approval, illustration: category,
    phone: '+1555010010' + (index + 1),
    hours: Object.fromEntries([1, 2, 3, 4, 5].map(day => [
      day, { opens: '08:00', closes: day === 5 && id === 'noon-deli' ? '13:00' : '22:00' },
    ])),
    ...(offset === undefined ? {} : { fridayOffsetMinutes: offset }),
  }));
  assert.deepEqual(JSON.parse(await readFile('server/data/directory.json', 'utf8')), { cities, listings });

  const temp = await mkdtemp(resolve('server/dist/directory-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const path = resolve(temp, 'snapshot.json');
  async function replace(contents: string) {
    await writeFile(path + '.tmp', contents);
    await rename(path + '.tmp', path);
  }
  await replace(JSON.stringify({ cities, listings }));
  const isolated = await startApp(t, path);
  const request = () => fetch(isolated + '/api/cities');
  assert.equal((await request()).status, 200);
  const modiin = { id: 'modiin', name: 'מודיעין', latitude: 31.898, longitude: 35.010 };
  const added = [...cities, modiin];
  await replace(JSON.stringify({ cities: added, listings }));
  const reloaded = await request();
  assert.equal(reloaded.status, 200);
  assert.deepEqual(await reloaded.json(), { cities: added.map(({ id, name }) => ({ id, name })) });

  const invalid = [
    '{',
    JSON.stringify({ cities: [...cities, cities[0]], listings }),
    JSON.stringify({ cities, listings: [...listings, listings[0]] }),
    JSON.stringify({ cities: added.slice(1), listings }),
    JSON.stringify({ cities: [{ ...cities[0], latitude: 91 }, cities[1]], listings }),
    JSON.stringify({ cities: [{ ...cities[0], longitude: -181 }, cities[1]], listings }),
    JSON.stringify({ cities, listings: [{ ...listings[0], hours: { 5: { opens: '22:00', closes: '08:00' } } }] }),
  ];
  async function assertUnavailable() {
    const unavailable = await request();
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await unavailable.json(), { error: 'directory_unavailable' });
  }
  for (const contents of invalid) {
    await replace(contents);
    await assertUnavailable();
  }
  await rm(path);
  await assertUnavailable();
  await replace(JSON.stringify({ cities: added, listings }));
  assert.equal((await request()).status, 200);
});

for (const endpoint of ['/api/cities', '/api/search?city=bnei-brak']) {
  test(`${endpoint} rejects malformed UTF-8 in a directory snapshot`, async (t) => {
    const temp = await mkdtemp(resolve('server/dist/directory-'));
    t.after(() => rm(temp, { recursive: true, force: true }));
    const path = resolve(temp, 'snapshot.json');
    const city = { ...cities[0], name: 'Bnei Brak' };
    const beforeName = '{"cities":[{"name":"';
    const afterName = `","id":"${city.id}","latitude":${city.latitude},"longitude":${city.longitude}}],"listings":[]}`;
    await writeFile(path, beforeName + city.name + afterName);
    const origin = await startApp(t, path);
    const request = () => fetch(origin + endpoint);
    assert.equal((await request()).status, 200);

    await writeFile(path, Buffer.concat([
      Buffer.from(beforeName),
      Buffer.from([0xff]),
      Buffer.from(afterName),
    ]));
    const unavailable = await request();
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await unavailable.json(), { error: 'directory_unavailable' });
  });
}
