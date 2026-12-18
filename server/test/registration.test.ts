import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const fixture = resolve('server/data/directory.json');
const MAX = 2 * 1024 * 1024;
const NOW = new Date('2026-06-10T09:00:00Z');

const form = {
  name: '  מאפיית הבדיקה ', category: 'food', city: 'bnei-brak', neighborhood: 'מרכז',
  phone: '050-123-4567', submitterPhone: '0501234568', opens: '08:00', closes: '20:00',
  fridayOffsetMinutes: '90',
};

function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

function jpeg(...extra: Buffer[]): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    ...extra,
    segment(0xdb, Buffer.alloc(65, 1)),
    segment(0xc0, Buffer.from([8, 0, 8, 0, 8, 1, 1, 0x11, 0])),
    segment(0xc4, Buffer.concat([Buffer.alloc(17), Buffer.from([0])])),
    segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    Buffer.from([0x12, 0x34, 0x56, 0xff, 0xd9]),
  ]);
}

/** A valid JPEG of exactly `size` bytes, padded with comment segments. */
function jpegOfSize(size: number): Buffer {
  const parts: Buffer[] = [];
  let missing = size - jpeg().length;
  while (missing > 0) {
    const payload = Math.min(65533, missing - 4);
    assert.ok(payload >= 0, 'padding fits');
    parts.push(segment(0xfe, Buffer.alloc(payload, 0x41)));
    missing -= payload + 4;
  }
  const bytes = jpeg(...parts);
  assert.equal(bytes.length, size);
  return bytes;
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

function png(...extra: Buffer[]): Buffer {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0])),
    ...extra,
    chunk('IDAT', Buffer.from([0x78, 0x9c, 0x63, 0x60, 0, 0, 0, 2, 0, 1])),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

type Part = { name: string; bytes: Buffer; type: string; filename?: string };

function multipart(fields: Record<string, string>, ...files: Part[]): FormData {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  for (const file of files) body.append(file.name, new Blob([new Uint8Array(file.bytes)], { type: file.type }), file.filename ?? 'upload.bin');
  return body;
}

type Registry = {
  get(id: string): { name: string; phone: string; submitterPhone: string; city: string; status: string;
    opens: string; closes: string; fridayOffsetMinutes: number; createdAt: string } | undefined;
  image(id: string): { type: string; bytes: Buffer } | undefined;
};

async function start(t: TestContext, options: { directoryFile?: string; now?: () => Date } = {}) {
  assert.ok(existsSync(src + 'moderation/registration.controller.js'), 'module exists');
  const loader = src + 'directory-app.js';
  const { createDirectoryApp } = await import(loader) as {
    createDirectoryApp(options: object): Promise<{ listen(port: number, host: string): Promise<unknown>;
      getUrl(): Promise<string>; close(): Promise<void>; get(token: unknown): unknown }>;
  };
  const registryLoader = src + 'moderation/registry.js';
  const { Registry: RegistryClass } = await import(registryLoader) as { Registry: unknown };
  const dir = mkdtempSync(join(tmpdir(), 'registration-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbFile = join(dir, 'registry.sqlite');
  const app = await createDirectoryApp({
    directoryFile: fixture, dbFile, dispatchIntervalMs: 0, now: () => NOW, ...options,
  });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  const reader = new DatabaseSync(dbFile, { readOnly: true });
  t.after(() => reader.close());
  const count = (table: string) => (reader.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  const counts = () => ({
    listings: count('listings'), listing_images: count('listing_images'), notification_outbox: count('notification_outbox'),
  });
  const post = (body: BodyInit, headers?: Record<string, string>) =>
    fetch(origin + '/api/listings', { method: 'POST', body, headers });
  return { dir, post, counts, reader, registry: app.get(RegistryClass) as Registry };
}

test('registration creates a pending listing with normalized fields and a submitted intent', async (t) => {
  let clockReads = 0;
  const { post, counts, reader, registry } = await start(t, { now: () => { clockReads++; return NOW; } });
  const before = counts();

  const response = await post(multipart(form));
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const text = await response.text();
  const body = JSON.parse(text) as { id: string; status: string };
  assert.deepEqual(Object.keys(body).sort(), ['id', 'status']);
  assert.equal(body.status, 'pending');
  assert.match(body.id, /^reg-/);
  assert.ok(!text.includes('972501234568') && !text.includes('0501234568'), 'no submitter phone echoed');
  assert.equal(clockReads, 1);

  const stored = registry.get(body.id);
  assert.equal(stored?.status, 'pending');
  assert.equal(stored?.name, 'מאפיית הבדיקה');
  assert.equal(stored?.phone, '+972501234567');
  assert.equal(stored?.submitterPhone, '+972501234568');
  assert.equal(stored?.fridayOffsetMinutes, 90);
  assert.equal(stored?.createdAt, NOW.toISOString());
  assert.deepEqual(counts(), { listings: before.listings + 1, listing_images: before.listing_images, notification_outbox: before.notification_outbox + 1 });
  const intent = reader.prepare('SELECT kind, recipient, status FROM notification_outbox WHERE listing_id = ?').get(body.id);
  assert.deepEqual({ ...intent }, { kind: 'submitted', recipient: '+972501234568', status: 'pending' });

  const defaulted = await post(multipart({ ...form, fridayOffsetMinutes: '' }));
  assert.equal(defaulted.status, 201);
  assert.equal(registry.get(((await defaulted.json()) as { id: string }).id)?.fridayOffsetMinutes, 60);
});

test('registration rejects invalid fields with field names and stores nothing', async (t) => {
  const { post, counts } = await start(t);
  const before = counts();
  const photo: Part = { name: 'image', bytes: jpeg(), type: 'image/jpeg' };

  const bad = await post(multipart({ ...form, name: '   ', phone: '12', opens: '21:00', fridayOffsetMinutes: '75' }));
  assert.equal(bad.status, 400);
  assert.equal(bad.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await bad.json(), {
    error: 'invalid_registration', fields: { name: 'required', phone: 'invalid', closes: 'invalid', fridayOffsetMinutes: 'invalid' },
  });

  const missingName: Record<string, string> = { ...form };
  delete missingName.name;
  const missing = await post(multipart(missingName));
  assert.deepEqual(await missing.json(), { error: 'invalid_registration', fields: { name: 'required' } });

  const json = await post(JSON.stringify(form), { 'content-type': 'application/json' });
  assert.equal(json.status, 400);
  assert.equal(((await json.json()) as { error: string }).error, 'invalid_registration');

  const twoFiles = await post(multipart(form, photo, photo));
  assert.equal(twoFiles.status, 400);
  assert.equal(((await twoFiles.json()) as { error: string }).error, 'invalid_registration');

  const otherField = await post(multipart(form, { ...photo, name: 'attachment' }));
  assert.equal(otherField.status, 400);
  assert.equal(((await otherField.json()) as { error: string }).error, 'invalid_registration');

  assert.deepEqual(counts(), before);
});

test('registration enforces image type and size server side', async (t) => {
  const { post, counts, registry } = await start(t);
  const before = counts();

  const exact = await post(multipart(form, { name: 'image', bytes: jpegOfSize(MAX), type: 'image/jpeg', filename: 'a.jpg' }));
  assert.equal(exact.status, 201);
  assert.equal(registry.image(((await exact.json()) as { id: string }).id)?.type, 'image/jpeg');
  const afterExact = counts();
  assert.equal(afterExact.listing_images, before.listing_images + 1);

  const tooBig = await post(multipart(form, { name: 'image', bytes: jpegOfSize(MAX + 1), type: 'image/jpeg', filename: 'a.jpg' }));
  assert.equal(tooBig.status, 413);
  assert.deepEqual(await tooBig.json(), { error: 'image_too_large' });

  const rejected: Part[] = [
    { name: 'image', bytes: Buffer.from('GIF89a\x01\0\x01\0\0\0\0;', 'latin1'), type: 'image/gif', filename: 'a.gif' },
    { name: 'image', bytes: Buffer.concat([Buffer.from('RIFF\x0c\0\0\0WEBPVP8 '), Buffer.alloc(8)]), type: 'image/webp', filename: 'a.webp' },
    { name: 'image', bytes: Buffer.from('not an image\n'), type: 'text/plain', filename: 'a.txt' },
    { name: 'image', bytes: Buffer.from('MZ\x90\0\x03\0\0\0', 'latin1'), type: 'application/octet-stream', filename: 'a.exe' },
    { name: 'image', bytes: Buffer.from('MZ\x90\0\x03\0\0\0', 'latin1'), type: 'image/png', filename: 'a.png' },
    { name: 'image', bytes: Buffer.from('<?php echo 1;'), type: 'image/jpeg', filename: 'a.jpg' },
    { name: 'image', bytes: png(), type: 'image/jpeg', filename: 'a.jpg' },
    { name: 'image', bytes: jpeg(), type: 'image/png', filename: 'a.png' },
  ];
  for (const part of rejected) {
    const response = await post(multipart(form, part));
    assert.equal(response.status, 415, `${part.type} ${part.filename}`);
    assert.deepEqual(await response.json(), { error: 'unsupported_image' });
  }
  assert.deepEqual(counts(), afterExact);
});

test('registration stores the image without metadata', async (t) => {
  const { post, registry } = await start(t);
  const exif = segment(0xe1, Buffer.from('Exif\0\0GPS-LATITUDE-MARKER', 'latin1'));
  const comment = segment(0xfe, Buffer.from('COMMENT-MARKER'));

  const jpegResponse = await post(multipart(form, { name: 'image', bytes: jpeg(exif, comment), type: 'image/jpeg' }));
  assert.equal(jpegResponse.status, 201);
  const storedJpeg = registry.image(((await jpegResponse.json()) as { id: string }).id);
  assert.equal(storedJpeg?.type, 'image/jpeg');
  assert.ok(storedJpeg?.bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])));
  assert.ok(!storedJpeg?.bytes.includes('GPS-LATITUDE-MARKER') && !storedJpeg?.bytes.includes('COMMENT-MARKER'));

  const text = chunk('tEXt', Buffer.from('Comment\0PNG-TEXT-MARKER', 'latin1'));
  const pngResponse = await post(multipart(form, { name: 'image', bytes: png(text), type: 'image/png' }));
  assert.equal(pngResponse.status, 201);
  const storedPng = registry.image(((await pngResponse.json()) as { id: string }).id);
  assert.equal(storedPng?.type, 'image/png');
  assert.ok(!storedPng?.bytes.includes('PNG-TEXT-MARKER'));
});

test('registration validates the city against the current directory snapshot', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'registration-dir-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'directory.json');
  copyFileSync(fixture, file);
  const { post, counts } = await start(t, { directoryFile: file });
  const before = counts();

  assert.equal((await post(multipart(form))).status, 201);

  const unknown = await post(multipart({ ...form, city: 'nowhere' }));
  assert.equal(unknown.status, 400);
  assert.deepEqual(await unknown.json(), { error: 'invalid_registration', fields: { city: 'invalid' } });

  const mixed = await post(multipart({ ...form, city: 'nowhere', name: '', phone: 'abc' }));
  assert.equal(mixed.status, 400);
  assert.deepEqual(await mixed.json(), {
    error: 'invalid_registration', fields: { name: 'required', phone: 'invalid', city: 'invalid' },
  });

  const snapshot = JSON.parse(readFileSync(fixture, 'utf8')) as { cities: { id: string }[]; listings: { city: string }[] };
  const kept = { ...snapshot, cities: snapshot.cities.filter(({ id }) => id !== 'bnei-brak'),
    listings: snapshot.listings.filter(({ city }) => city !== 'bnei-brak') };
  writeFileSync(file, JSON.stringify(kept));
  const removed = await post(multipart(form));
  assert.equal(removed.status, 400);
  assert.deepEqual(await removed.json(), { error: 'invalid_registration', fields: { city: 'invalid' } });

  writeFileSync(file, '{ not json');
  const broken = await post(multipart(form));
  assert.equal(broken.status, 503);
  assert.deepEqual(await broken.json(), { error: 'directory_unavailable' });

  assert.equal(counts().listings, before.listings + 1);
});
