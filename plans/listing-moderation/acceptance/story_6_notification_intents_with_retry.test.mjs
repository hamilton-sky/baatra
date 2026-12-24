import assert from 'node:assert/strict';
import {
  TOKEN, PHONE, WHATSAPP, T0, valid, withApp, mustRegister, approve, reject, searchCity, outbox, captured, until, sleep,
  lines, http,
} from './lib.mjs';

export const tests = [];
const test = (id, name, run) => tests.push({id, name, run});

const fast = {dispatchIntervalMs: 20};
const byKind = (app, id) => Object.fromEntries(outbox(app.dbFile, 'listing_id = ?', id).map(row => [row.kind, row]));
const bodyOf = (app, outboxId) => captured(app.dbFile).filter(c => c.outbox_id === outboxId);

// Requirement: notify-intents Registering, approving and rejecting each add one notification intent addressed to the WhatsApp phone, captured by the local adapter within 60 seconds of the fixed clock, in Hebrew, with the rejection reason verbatim, a private resubmit link in the rejection message only (skywrights/plans/resubmit-listing-teammate.md, which replaces "no resubmit link"), and no intent is addressed to the business phone.
test('notify-intents', 'registering, approving and rejecting each add one intent for the WhatsApp phone, captured in Hebrew with the exact texts', async () => {
  await withApp({options: fast}, async app => {
    const name = 'מאפיית התראות';
    const reason = 'חסר שם רחוב, אנא תקנו ושלחו שוב!';
    const accepted = await mustRegister(app.origin, {...valid, name});
    const refused = await mustRegister(app.origin, {...valid, name: 'עסק נדחה'});
    assert.equal((await approve(app.origin, accepted)).status, 200);
    assert.equal((await reject(app.origin, refused, reason)).status, 200);
    app.clock.advance(5_000);
    for (const id of [accepted, refused]) {
      await until(() => outbox(app.dbFile, "listing_id = ? AND status = 'sent'", id).length === outbox(app.dbFile, 'listing_id = ?', id).length, 'intents sent for ' + id);
    }
    const a = byKind(app, accepted);
    const r = byKind(app, refused);
    assert.deepEqual(Object.keys(a).sort(), ['approved', 'submitted'], 'one submitted and one approved intent');
    assert.deepEqual(Object.keys(r).sort(), ['rejected', 'submitted'], 'one submitted and one rejected intent');
    assert.equal(outbox(app.dbFile).length, 4, 'exactly four intents in all');
    const rejection = bodyOf(app, r.rejected.id)[0].body;
    const link = rejection.match(/http:\/\/127\.0\.0\.1:3000\/resubmit#[A-Za-z0-9_-]{43}$/)?.[0];
    assert.ok(link, 'the rejection message ends with a resubmit link: ' + rejection);
    const expected = [
      [a.submitted, `קיבלנו את הרישום של "${name}". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.`],
      [a.approved, `הרישום של "${name}" אושר והעסק מופיע עכשיו בבאתרא.`],
      [r.submitted, 'קיבלנו את הרישום של "עסק נדחה". הוא בבדיקה ונעדכן אותך כשהבדיקה תסתיים.'],
      [r.rejected, `הרישום של "עסק נדחה" לא אושר. סיבה: ${reason}\nלתיקון ולשליחה מחדש: ${link}`],
    ];
    for (const [intent, text] of expected) {
      assert.equal(intent.recipient, WHATSAPP, intent.kind + ' is addressed to the WhatsApp phone');
      const rows = bodyOf(app, intent.id);
      assert.equal(rows.length, 1, intent.kind + ' is captured exactly once');
      assert.equal(rows[0].body, text);
      assert.equal(rows[0].recipient, WHATSAPP);
      assert.equal(rows[0].channel, 'local-capture');
      const at = new Date(rows[0].captured_at).getTime() - new Date(T0).getTime();
      assert.ok(at >= 0 && at <= 60_000, 'captured within 60 seconds of the fixed clock: ' + rows[0].captured_at);
    }
    assert.deepEqual(JSON.parse(r.rejected.payload), {name: 'עסק נדחה', reason});
    assert.deepEqual(JSON.parse(a.approved.payload), {name});
    for (const intent of [...Object.values(a), ...Object.values(r)]) assert.notEqual(intent.recipient, PHONE, 'never the business phone');
    for (const row of captured(app.dbFile)) assert.notEqual(row.recipient, PHONE, 'nothing captured for the business phone');
    for (const intent of [a.submitted, a.approved, r.submitted]) {
      assert.ok(!bodyOf(app, intent.id)[0].body.match(/https?:|www\.|\/register|\/resubmit|href/i), 'no link in the ' + intent.kind + ' message');
    }
    assert.equal(rejection.match(/https?:|www\.|\/register|href/gi).length, 1, 'exactly one link');
    assert.equal(captured(app.dbFile).length, 4);
  });
});

// notify-intents: another test of the Requirement line of notify-intents in spec.md, as quoted above
// Edge case: Form bypassed, fields missing or invalid | 400 `invalid_registration` with `fields`, nothing stored, no intent
test('notify-intents', 'refused actions (empty reason, repeated decision, invalid registration) queue no intent', async () => {
  await withApp({options: fast}, async app => {
    const id = await mustRegister(app.origin, {...valid, name: 'בדיקה'});
    await reject(app.origin, id, '   ');
    await approve(app.origin, id);
    await approve(app.origin, id);
    await reject(app.origin, id, 'מאוחר מדי');
    await http(app.origin, '/api/listings', {method: 'POST', body: new FormData()});
    assert.deepEqual(outbox(app.dbFile).map(row => row.kind).sort(), ['approved', 'submitted']);
  });
});

// ---------- notify-outage-retry ----------

// Requirement: notify-outage-retry While the local capture is simulated as down, approval and rejection still succeed and publish, the intent stays pending with its attempts and last_error recorded, the server logs exactly one line per failed attempt in the form given under Interfaces (intent id, kind, attempt number and the error message, never a phone number, message body, rejection reason, business name or token), and once the outage ends and the clock passes the backoff the intent is captured exactly once.
const LINE = /^.*local-capture delivery failed id=(\S+) kind=(submitted|approved|rejected) attempt=(\d+) outcome=(retry|failed): (.+)$/;

function assertCleanLogs(app, secrets) {
  for (const line of app.output.lines) {
    for (const secret of secrets) assert.ok(!line.includes(secret), 'a server output line leaks "' + secret + '": ' + line);
  }
  for (const line of lines(app)) assert.match(line, LINE);
}

// notify-outage-retry: another test of the Requirement line of notify-outage-retry in spec.md, as quoted above
// Edge case: Capture channel down at approval | approval commits; intent retried later. A delivery attempt fails | `attempts` and `last_error` are stored and one server log line is written for that attempt, with no phone, body, reason or token
test('notify-outage-retry', 'while the capture is down approval and rejection still succeed and publish; intents stay pending with attempts, last_error and one log line per failed attempt', async () => {
  const down = {value: true};
  await withApp({options: {...fast, notifyOutage: () => down.value}}, async app => {
    const name = 'מאפיית תקלה';
    const secrets = [WHATSAPP, '501230002', '501230001', PHONE, name, 'סיבה סודית לדחייה', 'עסק נדחה בתקלה', TOKEN];
    const first = await mustRegister(app.origin, {...valid, name});
    const second = await mustRegister(app.origin, {...valid, name: 'עסק נדחה בתקלה'});
    const approved = await approve(app.origin, first);
    assert.equal(approved.status, 200, 'approval succeeds during the outage');
    assert.deepEqual(approved.json(), {id: first, status: 'approved'});
    const rejected = await reject(app.origin, second, 'סיבה סודית לדחייה');
    assert.equal(rejected.status, 200, 'rejection succeeds during the outage');
    assert.deepEqual((await searchCity(app.origin, '&q=' + encodeURIComponent('תקלה'))).map(r => r.id), [first], 'the approved listing publishes');
    await until(() => outbox(app.dbFile, "status = 'pending' AND attempts >= 1").length === 4, 'four intents attempted once');
    await sleep(300);
    const rows = outbox(app.dbFile);
    assert.equal(rows.length, 4);
    for (const row of rows) {
      assert.equal(row.status, 'pending', row.kind);
      assert.equal(row.attempts, 1, 'the backoff holds the retry while the clock is fixed: ' + row.kind);
      assert.equal(row.last_error, 'provider unavailable');
      assert.equal(new Date(row.next_attempt_at).getTime(), new Date(T0).getTime() + 30_000, 'next attempt is 30 s after the first failure');
    }
    assert.equal(captured(app.dbFile).length, 0, 'nothing is captured while the capture is down');
    const logged = lines(app).map(line => line.match(LINE));
    assert.equal(logged.length, 4, 'exactly one log line per failed attempt: ' + lines(app).join(' | '));
    assert.ok(logged.every(Boolean), 'every delivery line has the documented form: ' + lines(app).join(' | '));
    assert.deepEqual(logged.map(m => m[1]).sort(), rows.map(row => String(row.id)).sort());
    for (const m of logged) {
      const row = rows.find(r => String(r.id) === m[1]);
      assert.equal(m[2], row.kind);
      assert.equal(m[3], '1');
      assert.equal(m[4], 'retry');
      assert.equal(m[5], 'provider unavailable');
    }
    assertCleanLogs(app, secrets);
    assert.equal((await app.admin('/api/admin/listings/' + second)).json().rejectionReason, 'סיבה סודית לדחייה');
  });
});

// notify-outage-retry: another test of the Requirement line of notify-outage-retry in spec.md, as quoted above
test('notify-outage-retry', 'once the outage ends and the clock passes the backoff each intent is captured exactly once, with exponential backoff before that', async () => {
  const down = {value: true};
  await withApp({options: {...fast, notifyOutage: () => down.value}}, async app => {
    const id = await mustRegister(app.origin, {...valid, name: 'עסק מתאושש'});
    await approve(app.origin, id);
    await until(() => outbox(app.dbFile, "status = 'pending' AND attempts = 1").length === 2, 'both intents attempted once');
    app.clock.advance(30_000);
    await until(() => outbox(app.dbFile, "status = 'pending' AND attempts = 2").length === 2, 'both intents attempted twice');
    for (const row of outbox(app.dbFile)) {
      assert.equal(new Date(row.next_attempt_at).getTime(), new Date(app.clock.iso).getTime() + 60_000, 'second backoff is 60 s: ' + row.kind);
    }
    assert.equal(lines(app).length, 4, 'one log line per failed attempt');
    assert.ok(lines(app).every(l => LINE.test(l)), 'documented form: ' + lines(app).join(' | '));
    assert.deepEqual(lines(app).map(l => Number(l.match(LINE)[3])).sort(), [1, 1, 2, 2]);
    down.value = false;
    await sleep(200);
    assert.equal(captured(app.dbFile).length, 0, 'the backoff has not passed yet, so nothing is sent');
    app.clock.advance(61_000);
    await until(() => outbox(app.dbFile, "status = 'sent'").length === 2, 'both intents sent after the outage');
    await sleep(300);
    const sent = captured(app.dbFile);
    assert.equal(sent.length, 2, 'captured exactly once each');
    assert.deepEqual(new Set(sent.map(row => row.outbox_id)).size, 2);
    assert.equal(lines(app).length, 4, 'no further failure lines');
  });
});

// notify-outage-retry: another test of the Requirement line of notify-outage-retry in spec.md, as quoted above
// Edge case: Intent still failing after 10 attempts | status `failed`, kept for inspection, no more retries
test('notify-outage-retry', 'after ten failed attempts the intent is failed, kept, and never retried; the backoff is capped at 15 minutes', async () => {
  const down = {value: true};
  await withApp({options: {...fast, notifyOutage: () => down.value}}, async app => {
    await mustRegister(app.origin, {...valid, name: 'עסק מתייאש'});
    const row = () => outbox(app.dbFile)[0];
    for (let attempt = 1; attempt <= 10; attempt++) {
      if (attempt > 1) app.clock.advance(16 * 60_000);
      await until(() => row().attempts === attempt, 'attempt ' + attempt);
      if (attempt < 10) {
        assert.equal(row().status, 'pending', 'pending after attempt ' + attempt);
        const wait = Math.min(30_000 * 2 ** (attempt - 1), 15 * 60_000);
        assert.equal(new Date(row().next_attempt_at).getTime(), new Date(app.clock.iso).getTime() + wait, 'backoff after attempt ' + attempt);
      }
    }
    assert.equal(row().status, 'failed');
    assert.equal(row().last_error, 'provider unavailable');
    const failures = lines(app).map(line => line.match(LINE));
    assert.equal(failures.length, 10, 'one line per attempt');
    assert.ok(failures.every(Boolean), 'documented form: ' + lines(app).join(' | '));
    assert.deepEqual(failures.map(m => [m[3], m[4]]), [...Array(9).keys()].map(i => [String(i + 1), 'retry']).concat([['10', 'failed']]));
    down.value = false;
    for (let step = 0; step < 3; step++) { app.clock.advance(16 * 60_000); await sleep(150); }
    assert.equal(row().attempts, 10, 'no more retries');
    assert.equal(row().status, 'failed', 'kept for inspection');
    assert.equal(captured(app.dbFile).length, 0);
    assert.equal(lines(app).length, 10);
  });
});
