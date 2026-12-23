import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

type Image = { type: 'image/jpeg' | 'image/png'; bytes: Buffer };
type NewListing = {
  name: string;
  category: string;
  city: string;
  neighborhood: string;
  phone: string;
  submitterPhone: string;
  opens: string;
  closes: string;
  fridayOffsetMinutes: number;
};
type Stored = NewListing & {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  hasImage: boolean;
};
type Intent = {
  id: string;
  kind: 'submitted' | 'approved' | 'rejected';
  listingId: string;
  recipient: string;
  payload: { name: string; reason?: string };
  attempts: number;
  createdAt: string;
};
type Decision = 'ok' | 'not_found' | 'not_pending';
type Registry = {
  close(): void;
  create(input: NewListing, image: Image | null, now: Date): string;
  get(id: string): Stored | undefined;
  pending(): Stored[];
  approved(): Stored[];
  image(id: string): Image | undefined;
  approve(id: string, adminId: string, now: Date): Decision;
  reject(id: string, reason: string, adminId: string, now: Date): Decision;
  due(now: Date, limit: number): Intent[];
  hasUndelivered(): boolean;
  markSent(id: string, now: Date): void;
  markFailed(id: string, error: string, now: Date, nextAttemptAt: Date, giveUp: boolean): void;
  capture(outboxId: string, recipient: string, body: string, now: Date): void;
};
type RegistryClass = { open(file: string): Registry };

const modulePath = fileURLToPath(new URL('../src/moderation/registry.js', import.meta.url));

async function load(): Promise<RegistryClass> {
  assert.ok(existsSync(modulePath), 'module exists');
  const specifier = modulePath;
  return (await import(specifier) as { Registry: RegistryClass }).Registry;
}

const LISTING: NewListing = {
  name: 'פלאפל הכיכר',
  category: 'food',
  city: 'jerusalem',
  neighborhood: 'מרכז',
  phone: '+97221234567',
  submitterPhone: '+972501234567',
  opens: '08:00',
  closes: '22:00',
  fridayOffsetMinutes: 60,
};
const PNG: Image = { type: 'image/png', bytes: Buffer.from([1, 2, 3, 4]) };
const T0 = new Date('2026-12-18T06:00:00.000Z');
const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);

function count(db: DatabaseSync, table: string): number {
  return (db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
}

test('registry applies migrations once and keeps rows across reopen', async () => {
  const Registry = await load();
  const dir = mkdtempSync(join(tmpdir(), 'registry-'));
  const file = join(dir, 'listings.sqlite');
  try {
    const first = Registry.open(file);
    const id = first.create(LISTING, PNG, T0);
    first.close();
    const second = Registry.open(file);
    assert.equal(second.get(id)?.name, LISTING.name);
    assert.deepEqual(second.image(id), PNG);
    second.close();
    const reader = new DatabaseSync(file, { readOnly: true });
    try {
      assert.equal(count(reader, 'schema_migrations'), 2);
      assert.equal(count(reader, 'listings'), 1);
    } finally {
      reader.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('registry creates the listing, image and submitted intent in one transaction', async () => {
  const Registry = await load();
  const dir = mkdtempSync(join(tmpdir(), 'registry-'));
  const file = join(dir, 'listings.sqlite');
  try {
    const registry = Registry.open(file);
    const id = registry.create(LISTING, PNG, T0);
    assert.match(id, /^reg-[0-9a-f]{16}$/);
    const stored = registry.get(id);
    assert.equal(stored?.status, 'pending');
    assert.equal(stored?.hasImage, true);
    assert.equal(stored?.createdAt, T0.toISOString());
    assert.equal(stored?.fridayOffsetMinutes, 60);
    assert.deepEqual(registry.due(T0, 10), [
      {
        id: registry.due(T0, 10)[0]?.id,
        kind: 'submitted',
        listingId: id,
        recipient: LISTING.submitterPhone,
        payload: { name: LISTING.name },
        attempts: 0,
        createdAt: T0.toISOString(),
      },
    ]);
    registry.close();

    const broken = Registry.open(file);
    const badImage = { type: 'image/gif', bytes: Buffer.from([1]) } as unknown as Image;
    assert.throws(() => broken.create(LISTING, badImage, at(1)));
    assert.equal(broken.pending().length, 1);
    broken.close();
    const reader = new DatabaseSync(file, { readOnly: true });
    try {
      assert.equal(count(reader, 'listings'), 1);
      assert.equal(count(reader, 'listing_images'), 1);
      assert.equal(count(reader, 'notification_outbox'), 1);
    } finally {
      reader.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('registry orders the pending queue by submission time then id', async () => {
  const Registry = await load();
  const registry = Registry.open(':memory:');
  try {
    const late = registry.create({ ...LISTING, name: 'late' }, null, at(60));
    const early = registry.create({ ...LISTING, name: 'early' }, PNG, at(0));
    const tied = [
      registry.create({ ...LISTING, name: 'tie a' }, null, at(30)),
      registry.create({ ...LISTING, name: 'tie b' }, null, at(30)),
    ].sort();
    const queue = registry.pending();
    assert.deepEqual(queue.map((row) => row.id), [early, ...tied, late]);
    assert.deepEqual(queue.map((row) => row.hasImage), [true, false, false, false]);
  } finally {
    registry.close();
  }
});

test('registry approve and reject have a single winner and queue one intent each', async () => {
  const Registry = await load();
  const registry = Registry.open(':memory:');
  try {
    const a = registry.create({ ...LISTING, name: 'a' }, null, at(0));
    const b = registry.create({ ...LISTING, name: 'b' }, null, at(1));
    assert.equal(registry.approve(a, 'admin-1', at(10)), 'ok');
    assert.equal(registry.approve(a, 'admin-2', at(11)), 'not_pending');
    assert.equal(registry.reject(a, 'no', 'admin-2', at(12)), 'not_pending');
    assert.equal(registry.reject(b, 'bad photo', 'admin-1', at(13)), 'ok');
    assert.equal(registry.approve(b, 'admin-2', at(14)), 'not_pending');
    assert.equal(registry.approve('reg-0000000000000000', 'admin-1', at(15)), 'not_found');
    assert.equal(registry.reject('missing', 'x', 'admin-1', at(15)), 'not_found');

    assert.deepEqual(registry.approved().map((row) => row.id), [a]);
    const approved = registry.get(a);
    assert.equal(approved?.reviewedBy, 'admin-1');
    assert.equal(approved?.reviewedAt, at(10).toISOString());
    assert.equal(registry.get(b)?.rejectionReason, 'bad photo');

    const intents = registry.due(at(100), 10);
    const kinds = (id: string) => intents.filter((i) => i.listingId === id).map((i) => i.kind).sort();
    assert.deepEqual(kinds(a), ['approved', 'submitted']);
    assert.deepEqual(kinds(b), ['rejected', 'submitted']);
    const rejected = intents.find((i) => i.kind === 'rejected');
    assert.deepEqual(rejected?.payload, { name: 'b', reason: 'bad photo' });

    assert.equal(registry.hasUndelivered(), true);
    const [first, second] = intents;
    registry.markFailed(first!.id, 'provider unavailable', at(101), at(160), false);
    assert.equal(registry.due(at(101), 10).some((i) => i.id === first!.id), false);
    assert.equal(registry.due(at(160), 10).find((i) => i.id === first!.id)?.attempts, 1);
    registry.capture(second!.id, second!.recipient, 'body', at(102));
    registry.markSent(second!.id, at(102));
    registry.markFailed(first!.id, 'provider unavailable', at(161), at(161), true);
    assert.equal(registry.due(at(1000), 10).some((i) => i.id === first!.id), false);
  } finally {
    registry.close();
  }
});

test('registry in memory mode works without a file', async () => {
  const Registry = await load();
  const registry = Registry.open(':memory:');
  try {
    assert.equal(registry.pending().length, 0);
    assert.equal(registry.hasUndelivered(), false);
    const id = registry.create(LISTING, null, T0);
    assert.equal(registry.get(id)?.hasImage, false);
    assert.equal(registry.image(id), undefined);
    assert.equal(registry.get('reg-ffffffffffffffff'), undefined);
  } finally {
    registry.close();
  }
});
