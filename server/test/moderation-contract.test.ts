import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

type Result =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; fields: Record<string, 'required' | 'invalid'> };
type Validate = (input: Record<string, unknown>) => Result;

const contractPath = '../../shared/moderation.js';
const contractUrl = new URL(contractPath, import.meta.url);
// Loaded inside each test so a missing module fails that test on an assertion, not the whole file.
async function validateRegistration(input: Record<string, unknown>): Promise<Result> {
  assert.ok(existsSync(contractUrl), 'shared/moderation module exists');
  return ((await import(contractUrl.href)) as { validateRegistration: Validate }).validateRegistration(input);
}

const valid = {
  name: ' Cafe Shalom ',
  category: 'food',
  city: 'tel-aviv',
  neighborhood: ' Florentin ',
  phone: '050-123 4567',
  submitterPhone: '+1234567',
  opens: '08:00',
  closes: '22:00',
};

async function phoneOf(phone: unknown) {
  const result = await validateRegistration({ ...valid, phone });
  return result.ok ? result.value.phone : result.fields.phone;
}

test('validateRegistration normalizes Israeli and international phones', async () => {
  assert.equal(await phoneOf('0501234567'), '+972501234567');
  assert.equal(await phoneOf('021234567'), '+97221234567');
  assert.equal(await phoneOf('(050) 123-4567'), '+972501234567');
  assert.equal(await phoneOf('+1234567'), '+1234567');
  const result = await validateRegistration(valid);
  assert.ok(result.ok);
  assert.equal(result.value.name, 'Cafe Shalom');
  assert.equal(result.value.neighborhood, 'Florentin');
  assert.equal(result.value.phone, '+972501234567');
  assert.equal(result.value.submitterPhone, '+1234567');
});

test('validateRegistration accepts Israeli numbers of 0 plus 8 or 9 digits and international numbers of 7 or 15 digits', async () => {
  for (const phone of ['021234567', '0501234567', '+1234567', '+123456789012345']) {
    assert.ok((await validateRegistration({ ...valid, phone })).ok, phone);
  }
});

test('validateRegistration rejects Israeli numbers of 0 plus 7 or 10 digits and international numbers of 6 or 16 digits', async () => {
  for (const phone of ['02123456', '05012345678', '+123456', '+1234567890123456', '1234567', '05012345a7']) {
    assert.equal(await phoneOf(phone), 'invalid', phone);
  }
});

test('validateRegistration names every bad field', async () => {
  const result = await validateRegistration({
    name: '   ',
    category: 'nope',
    city: 'Tel Aviv',
    neighborhood: 'a\u0007b',
    phone: 12345,
    opens: '8:00',
    closes: null,
    fridayOffsetMinutes: 50,
    extra: 'ignored',
  });
  assert.ok(!result.ok);
  assert.deepEqual(result.fields, {
    name: 'required',
    category: 'invalid',
    city: 'invalid',
    neighborhood: 'invalid',
    phone: 'invalid',
    submitterPhone: 'required',
    opens: 'invalid',
    closes: 'invalid',
    fridayOffsetMinutes: 'invalid',
  });
  assert.equal((await validateRegistration({ ...valid, name: 'x'.repeat(101) })).ok, false);
  assert.ok((await validateRegistration({ ...valid, name: '😀'.repeat(100) })).ok);
});

test('validateRegistration defaults the Erev Shabbat offset to 60', async () => {
  for (const fridayOffsetMinutes of [undefined, '', '60', 60]) {
    const result = await validateRegistration({ ...valid, fridayOffsetMinutes });
    assert.ok(result.ok);
    assert.equal(result.value.fridayOffsetMinutes, 60);
  }
  for (const fridayOffsetMinutes of [40, '90']) {
    const result = await validateRegistration({ ...valid, fridayOffsetMinutes });
    assert.ok(result.ok);
    assert.equal(result.value.fridayOffsetMinutes, Number(fridayOffsetMinutes));
  }
});

test('validateRegistration rejects reversed or malformed hours', async () => {
  for (const [opens, closes] of [['22:00', '08:00'], ['08:00', '08:00'], ['24:00', '23:00'], ['08:60', '23:00'], ['08:00', '9:00']]) {
    assert.equal((await validateRegistration({ ...valid, opens, closes })).ok, false, `${opens}-${closes}`);
  }
  assert.ok((await validateRegistration({ ...valid, opens: '00:00', closes: '23:59' })).ok);
});
