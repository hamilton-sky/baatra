import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

test('production search intersects city, category and normalized keyword', async (t) => {
  const origin = await startApp(t);
  assert.equal((await fetch(origin + '/api/cities')).status, 200);
  for (const [query, expected] of [
    ['city=bnei-brak&category=food&q=+%EF%BC%A1TLAS+&openNow=false', ['atlas-bakery']],
    ['city=jerusalem&category=food&q=Atlas', ['atlas-jerusalem']],
    ['city=bnei-brak&category=fashion&q=Atlas', []],
    ['city=bnei-brak&q=%D7%9E%D7%96%D7%A8%D7%97', ['noon-deli']],
    ['city=bnei-brak', ['atlas-bakery', 'button-studio', 'noon-deli']],
  ] as const) {
    const response = await fetch(origin + '/api/search?' + query);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const { results } = await response.json();
    assert.deepEqual(results.map(({ id }: { id: string }) => id), expected);
    for (const result of results) {
      assert.deepEqual(Object.keys(result).sort(), [
        'category', 'cityName', 'hours', 'id', 'illustration', 'name', 'neighborhood', 'phone', 'status',
      ]);
      assert.deepEqual(Object.keys(result.hours).sort(), ['closes', 'fridayClosingAvailable', 'opens']);
    }
  }

  for (const query of [
    '', 'city=', 'city=unknown', 'city=bnei-brak&category=unknown', 'city=bnei-brak&category=',
    'city=bnei-brak&city=jerusalem', 'city=bnei-brak&c%69ty=bnei-brak', 'city=bnei-brak&category=food&category=food',
    'city=bnei-brak&q=Atlas&q=Atlas', 'city=bnei-brak&openNow=true&openNow=false', 'city=bnei-brak&extra=x',
    'city=bnei-brak&q=%', 'city=bnei-brak&q=%E0%A4', 'city=bnei-brak&%FF=x', 'city=bnei-brak&q=+',
    'city=bnei-brak&q=%0AAtlas', 'city=bnei-brak&q=Atlas%7F', 'city=bnei-brak&q=' + 'x'.repeat(101),
    '%3Fcity=bnei-brak', '?city=bnei-brak',
    'city=bnei-brak&openNow=TRUE', 'city=bnei-brak&openNow=', 'city=bnei-brak&q', 'city=bnei-brak&',
  ]) {
    const response = await fetch(origin + '/api/search?' + query);
    assert.equal(response.status, 400, query);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'invalid_search' }, query);
  }
});


test('production search matches literal Unicode caseless substrings in names and neighborhoods', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'directory-keywords-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const directoryFile = join(directory, 'directory.json');
  const snapshot = JSON.parse(await readFile('server/data/directory.json', 'utf8'));
  snapshot.listings[0].name = 'ΟΣ [a.b] Straße ΐname';
  snapshot.listings[0].neighborhood = 'Ϊ́area';
  snapshot.listings[1].name = 'Ϊ́name';
  snapshot.listings[1].neighborhood = 'ΟΣ STRAẞE ıhlamur ΐarea';
  await writeFile(directoryFile, JSON.stringify(snapshot));
  const origin = await startApp(t, directoryFile);

  for (const [keyword, expected] of [
    ['Σ', ['atlas-bakery', 'button-studio']],
    ['οσ', ['atlas-bakery', 'button-studio']],
    ['［Ａ．Ｂ］', ['atlas-bakery']],
    ['[a.b', ['atlas-bakery']],
    ['a.*', []],
    ['.', ['atlas-bakery']],
    ['STRASSE', ['atlas-bakery', 'button-studio']],
    ['straße', ['atlas-bakery', 'button-studio']],
    ['IHlamur', []],
    ['ıhlamur', ['button-studio']],
    ['Ϊ́name', ['atlas-bakery', 'button-studio']],
    ['ΐname', ['atlas-bakery', 'button-studio']],
    ['Ϊ́area', ['atlas-bakery', 'button-studio']],
    ['ΐarea', ['atlas-bakery', 'button-studio']],
  ] as const) {
    const query = new URLSearchParams({ city: 'bnei-brak', q: keyword });
    const response = await fetch(origin + '/api/search?' + query);
    assert.equal(response.status, 200);
    const { results } = await response.json();
    assert.deepEqual(results.map(({ id }: { id: string }) => id), expected, keyword);
  }
});
