import assert from 'node:assert/strict';
import {readdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  ADMINS, TOKEN, valid, withApp, http, formData, mustRegister, queue, outbox, spawnServer, admin,
} from './lib.mjs';
import {makePng} from './images.mjs';
import {snapshot} from '../../discovery/acceptance/fixture.mjs';

export const tests = [];
const test = (id, name, run) => tests.push({id, name, run});

const png = {bytes: makePng(), type: 'image/png', filename: 'a.png'};

// Edge case: Registration request is not multipart/form-data (for example JSON with valid fields), has a second file, or sends a file under another field name | 400 invalid_registration, nothing stored, no intent
test('reg-server-validation', 'a JSON body with valid fields, a second file, or a file under another field name answers 400 invalid_registration and stores nothing', async () => {
  await withApp(async app => {
    await mustRegister(app.origin, {...valid, name: 'עסק קיים'});
    const queueBefore = (await queue(app.origin)).length;
    const outboxBefore = outbox(app.dbFile).length;
    const attempts = {
      'JSON body with valid fields': () => http(app.origin, '/api/listings', {
        method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(valid),
      }),
      'urlencoded body with valid fields': () => http(app.origin, '/api/listings', {
        method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams(valid).toString(),
      }),
      'two files': () => http(app.origin, '/api/listings', {method: 'POST', body: formData(valid, [png, {...png, filename: 'b.png'}])}),
      'file under another field name': () => http(app.origin, '/api/listings', {method: 'POST', body: formData(valid, {...png, field: 'photo'})}),
    };
    for (const [label, attempt] of Object.entries(attempts)) {
      const response = await attempt();
      assert.equal(response.status, 400, label);
      assert.equal(response.json().error, 'invalid_registration', label);
    }
    assert.equal((await queue(app.origin)).length, queueBefore, 'queue unchanged');
    assert.equal(outbox(app.dbFile).length, outboxBefore, 'no intent queued');
  });
});

// Edge case: /register, /admin/review, /listing/:id opened directly or reloaded | the HTML shell; /api/... unknowns still return JSON 404
test('reg-form-mobile-rtl', '/register opened directly serves the HTML shell and unknown /api paths keep the JSON 404', async () => {
  await withApp(async app => {
    const shell = await http(app.origin, '/register');
    assert.equal(shell.status, 200);
    assert.match(shell.headers.get('content-type') ?? '', /text\/html/);
    assert.match(shell.text, /id="root"/);
    const unknown = await http(app.origin, '/api/unknown-route');
    assert.equal(unknown.status, 404);
    assert.match(unknown.headers.get('content-type') ?? '', /json/);
  });
});

// admin-queue-detail: another test of the Requirement line of admin-queue-detail in spec.md, as quoted above
test('admin-queue-detail', '/admin and /admin/review opened directly serve the HTML shell, which holds no listing data', async () => {
  await withApp(async app => {
    await mustRegister(app.origin, {...valid, name: 'עסק שלא בשלד'});
    for (const path of ['/admin/review', '/admin']) {
      const shell = await http(app.origin, path);
      assert.equal(shell.status, 200, path);
      assert.match(shell.headers.get('content-type') ?? '', /text\/html/, path);
      assert.match(shell.text, /id="root"/, path);
      assert.ok(!shell.text.includes('עסק שלא בשלד'), path + ' holds no data');
    }
  });
});

// Edge case: DIRECTORY_DB_FILE unset | in-memory store, one stderr warning, nothing written to disk
test('persistence-restart', 'with DIRECTORY_DB_FILE unset the server keeps registrations in memory, prints one stderr warning and writes nothing to disk', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lm-acceptance-'));
  try {
    await writeFile(join(dir, 'directory.json'), JSON.stringify(snapshot()));
    const env = {DIRECTORY_FILE: join(dir, 'directory.json'), BAATRA_ADMINS: ADMINS};
    const server = await spawnServer({...env, DIRECTORY_DB_FILE: undefined}, dir);
    try {
      const id = await mustRegister(server.origin, {...valid, name: 'בזיכרון בלבד'}, png);
      assert.equal((await admin(server.origin)('/api/admin/listings/' + id)).json().name, 'בזיכרון בלבד', 'it works in memory');
    } finally { await server.stop(); }
    const warnings = server.stderr.split('\n').map(line => line.trim()).filter(line =>
      line && !/ExperimentalWarning|--trace-warnings|^\(Use `node/.test(line));
    assert.equal(warnings.length, 1, 'exactly one stderr warning, got: ' + JSON.stringify(warnings));
    assert.ok(!server.output.includes(TOKEN));
    assert.deepEqual((await readdir(dir)).sort(), ['directory.json'], 'nothing was written to disk');
  } finally { await rm(dir, {recursive: true, force: true}); }
});
