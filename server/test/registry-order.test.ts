import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

type Listing = {
  name: string; category: string; city: string; neighborhood: string; phone: string;
  submitterPhone: string; opens: string; closes: string; fridayOffsetMinutes: number;
};
type Intent = { id: string; kind: string; listingId: string };
type Registry = {
  close(): void;
  create(input: Listing, image: null, now: Date): string;
  approve(id: string, adminId: string, now: Date): string;
  due(now: Date, limit: number): Intent[];
};
type RegistryClass = { open(file: string): Registry };

const modulePath = fileURLToPath(new URL('../src/moderation/registry.js', import.meta.url));
const LISTING: Listing = {
  name: 'פלאפל הכיכר', category: 'food', city: 'jerusalem', neighborhood: 'מרכז', phone: '+97221234567',
  submitterPhone: '+972501234567', opens: '08:00', closes: '22:00', fridayOffsetMinutes: 60,
};
// The registry is opened directly, so no app or dispatcher runs here (dispatchIntervalMs: 0 elsewhere).
const T0 = new Date('2026-12-18T06:00:00.000Z');

async function load(): Promise<RegistryClass> {
  assert.ok(existsSync(modulePath), 'module exists');
  const specifier = modulePath;
  return (await import(specifier) as { Registry: RegistryClass }).Registry;
}

/** Creates and approves `count` listings at one instant, returning the intents in creation order. */
function fill(registry: Registry, count: number): { kind: string; listingId: string }[] {
  const expected: { kind: string; listingId: string }[] = [];
  for (let index = 0; index < count; index += 1) {
    const listingId = registry.create(LISTING, null, T0);
    expected.push({ kind: 'submitted', listingId });
    registry.approve(listingId, 'reviewer-1', T0);
    expected.push({ kind: 'approved', listingId });
  }
  return expected;
}

test('outbox rows created in the same millisecond list in creation order', async () => {
  const Registry = await load();
  const registry = Registry.open(':memory:');
  try {
    const expected = fill(registry, 25);
    const listed = registry.due(T0, 1000).map(({ kind, listingId }) => ({ kind, listingId }));
    assert.deepEqual(listed, expected);
  } finally {
    registry.close();
  }
});

test('outbox ids stay unique and sorted across a reopened database', async () => {
  const Registry = await load();
  const dir = mkdtempSync(join(tmpdir(), 'registry-order-'));
  const file = join(dir, 'listings.sqlite');
  try {
    const first = Registry.open(file);
    const before = fill(first, 10);
    first.close();
    const second = Registry.open(file);
    const after = fill(second, 10);
    try {
      const intents = second.due(T0, 1000);
      const ids = intents.map((intent) => intent.id);
      assert.equal(new Set(ids).size, ids.length);
      for (const id of ids) assert.match(id, /^out-/);
      assert.deepEqual(ids, [...ids].sort());
      assert.deepEqual(
        intents.map(({ kind, listingId }) => ({ kind, listingId })),
        [...before, ...after],
      );
    } finally {
      second.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
