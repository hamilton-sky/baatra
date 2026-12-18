import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
  TOKEN, ADMINS, valid, makeClock, startApp, http, admin, mustRegister, approve, reject, outbox, migrations, spawnServer,
  searchCity, T0,
} from './lib.mjs';
import {makeJpeg, makePng} from './images.mjs';
import {snapshot} from '../../discovery/acceptance/fixture.mjs';

export const tests = [];
const test = (id, name, run) => tests.push({id, name, run});

const png = {bytes: makePng(), type: 'image/png', filename: 'a.png'};
const jpg = {bytes: makeJpeg(), type: 'image/jpeg', filename: 'a.jpg'};

async function inFolder(run) {
  const dir = await mkdtemp(join(tmpdir(), 'lm-acceptance-'));
  try {
    await writeFile(join(dir, 'directory.json'), JSON.stringify(snapshot()));
    return await run({dir, directoryFile: join(dir, 'directory.json'), dbFile: join(dir, 'listings.sqlite')});
  } finally { await rm(dir, {recursive: true, force: true}); }
}

async function readAll(origin, ids) {
  const call = admin(origin);
  const out = {};
  for (const id of ids) {
    const detail = await call('/api/admin/listings/' + id);
    assert.equal(detail.status, 200, 'GET /api/admin/listings/' + id);
    const image = await call('/api/admin/listings/' + id + '/image');
    out[id] = {detail: detail.json(), image: image.status === 200 ? image.buf.toString('base64') : image.status};
  }
  return out;
}

// Requirement: persistence-restart After closing the app and creating a new one on the same database file, pending, approved and rejected listings (read with GET /api/admin/listings/:id), their images (GET /api/admin/listings/:id/image) and undelivered intents (the notification_outbox table) are still present and the schema_migrations row count is unchanged, and a spawned node server/dist/server/src/main.js keeps a registration across a process restart and prints neither the WhatsApp phone nor the admin token.
// Edge case: App restarted on the same database file | all rows and images persist; migrations do not repeat
test('persistence-restart', 'after closing and recreating the app on the same file, listings, images and undelivered intents are still there and migrations do not repeat', async () => {
  await inFolder(async ({directoryFile, dbFile}) => {
    const clock = makeClock(T0);
    const options = {directoryFile, dbFile, admins: ADMINS, now: clock.now, dispatchIntervalMs: 0};
    const first = await startApp(options);
    let ids;
    let before;
    let intents;
    let applied;
    try {
      const pending = await mustRegister(first.origin, {...valid, name: 'ממתין לשמירה'}, png);
      const approved = await mustRegister(first.origin, {...valid, name: 'מאושר לשמירה'}, jpg);
      const rejected = await mustRegister(first.origin, {...valid, name: 'נדחה לשמירה'});
      assert.equal((await approve(first.origin, approved)).status, 200);
      assert.equal((await reject(first.origin, rejected, 'סיבה לשמירה')).status, 200);
      ids = [pending, approved, rejected];
      before = await readAll(first.origin, ids);
      assert.equal(before[rejected].detail.rejectionReason, 'סיבה לשמירה');
      intents = outbox(dbFile);
      applied = migrations(dbFile);
      assert.equal(intents.length, 5, 'three submitted, one approved, one rejected intent');
      assert.ok(applied.length > 0, 'schema_migrations has rows');
    } finally { await first.app.close(); }
    const second = await startApp(options);
    try {
      assert.deepEqual(await readAll(second.origin, ids), before, 'listings and images survive the restart');
      assert.deepEqual(outbox(dbFile), intents, 'undelivered intents survive the restart');
      assert.deepEqual(migrations(dbFile), applied, 'migrations did not repeat');
      assert.equal(migrations(dbFile).length, applied.length);
      assert.deepEqual((await searchCity(second.origin, '&q=' + encodeURIComponent('לשמירה'))).map(row => row.id), [ids[1]], 'only the approved listing is public');
      assert.equal((await http(second.origin, '/api/listings/' + ids[0])).status, 404);
    } finally { await second.app.close(); }
  });
});

// persistence-restart: another test of the Requirement line of persistence-restart in spec.md, as quoted above
test('persistence-restart', 'a spawned main.js keeps a registration across a process restart and prints neither the WhatsApp phone nor the admin token', async () => {
  await inFolder(async ({dir, directoryFile, dbFile}) => {
    const env = {DIRECTORY_FILE: directoryFile, DIRECTORY_DB_FILE: dbFile, BAATRA_ADMINS: ADMINS};
    const first = await spawnServer(env, dir);
    let id;
    let before;
    try {
      id = await mustRegister(first.origin, {...valid, name: 'שורד הפעלה מחדש'}, png);
      assert.equal((await admin(first.origin)('/api/admin/listings/' + id)).status, 200);
      before = await readAll(first.origin, [id]);
    } finally { await first.stop(); }
    const second = await spawnServer(env, dir);
    try {
      assert.deepEqual(await readAll(second.origin, [id]), before, 'the registration is still there after a process restart');
      assert.equal((await approve(second.origin, id)).status, 200);
      assert.equal((await searchCity(second.origin, '&q=' + encodeURIComponent('שורד'))).length, 1);
    } finally { await second.stop(); }
    for (const run of [first, second]) {
      for (const secret of [TOKEN, '+972501230002', '0501230002', '501230002', '050-123-0002']) {
        assert.ok(!run.output.includes(secret), 'server output prints "' + secret + '"');
      }
    }
  });
});
