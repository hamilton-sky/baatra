import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

type Sanitized =
  | { ok: true; type: 'image/jpeg' | 'image/png'; bytes: Buffer }
  | { ok: false; reason: 'too_large' | 'unsupported' };
type SanitizeImage = (
  bytes: Uint8Array,
  options: { maxBytes: number; declaredType?: string },
) => Sanitized;

const modulePath = fileURLToPath(new URL('../src/moderation/image.js', import.meta.url));

async function load(): Promise<SanitizeImage> {
  assert.ok(existsSync(modulePath), 'module exists');
  const specifier = modulePath;
  return (await import(specifier) as { sanitizeImage: SanitizeImage }).sanitizeImage;
}

const MAX = 1024 * 1024;
const UNSUPPORTED = { ok: false, reason: 'unsupported' };

function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

const SOI = Buffer.from([0xff, 0xd8]);
const EOI = Buffer.from([0xff, 0xd9]);
const JFIF = segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1'));
const DQT = segment(0xdb, Buffer.alloc(65, 1));
const SOF = segment(0xc0, Buffer.from([8, 0, 8, 0, 8, 1, 1, 0x11, 0]));
const DHT = segment(0xc4, Buffer.concat([Buffer.alloc(17), Buffer.from([0])]));
const DRI = segment(0xdd, Buffer.from([0, 2]));
const SOS = segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0]));
// Entropy-coded data with a stuffed FF00 and restart markers RST0 and RST1.
const SCAN = Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0xff, 0x00, 0xff, 0xd1, 0x78]);

function jpeg(...extra: Buffer[]): Buffer {
  return Buffer.concat([SOI, JFIF, ...extra, DQT, SOF, DHT, DRI, SOS, SCAN, EOI]);
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

const IHDR = chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]));
const IDAT = chunk('IDAT', Buffer.from([0x78, 0x9c, 0x63, 0x60, 0, 0, 0, 2, 0, 1]));
const IEND = chunk('IEND', Buffer.alloc(0));
const GAMA = chunk('gAMA', Buffer.from([0, 1, 0x86, 0xa0]));

function png(...extra: Buffer[]): Buffer {
  return Buffer.concat([PNG_SIGNATURE, IHDR, GAMA, ...extra, IDAT, IEND]);
}

test('sanitizeImage accepts JPEG and PNG by signature', async () => {
  const sanitizeImage = await load();
  const j = sanitizeImage(jpeg(), { maxBytes: MAX });
  assert.ok(j.ok);
  assert.equal(j.type, 'image/jpeg');
  assert.ok(Buffer.isBuffer(j.bytes));
  assert.deepEqual(j.bytes, jpeg());
  const p = sanitizeImage(png(), { maxBytes: MAX, declaredType: 'image/png' });
  assert.ok(p.ok);
  assert.equal(p.type, 'image/png');
  assert.deepEqual(p.bytes, png());
});

test('sanitizeImage strips EXIF, XMP, comment and text metadata', async () => {
  const sanitizeImage = await load();
  const exif = segment(0xe1, Buffer.from('Exif\0\0GPSLatitude 32.0853 GPSLongitude 34.7818'));
  const xmp = segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>', 'latin1'));
  const icc = segment(0xe2, Buffer.from('ICC_PROFILE\0\x01\x01profile', 'latin1'));
  const photoshop = segment(0xed, Buffer.from('Photoshop 3.0\0', 'latin1'));
  const adobe = segment(0xee, Buffer.from('Adobe\0\x64\0\0\0\0\x01', 'latin1'));
  const comment = segment(0xfe, Buffer.from('taken at home'));
  const j = sanitizeImage(jpeg(exif, xmp, icc, photoshop, adobe, comment), { maxBytes: MAX });
  assert.ok(j.ok);
  for (const needle of ['Exif', 'GPSLatitude', 'xmpmeta', 'ICC_PROFILE', 'Photoshop', 'taken at home']) {
    assert.equal(j.bytes.includes(needle), false, needle);
  }
  assert.deepEqual(j.bytes, Buffer.concat([SOI, JFIF, adobe, DQT, SOF, DHT, DRI, SOS, SCAN, EOI]));

  const text = chunk('tEXt', Buffer.from('Comment\0secret place'));
  const exifChunk = chunk('eXIf', Buffer.from('Exif GPS'));
  const others = [
    chunk('zTXt', Buffer.from('a\0\0x')),
    chunk('iTXt', Buffer.from('a\0\0\0\0\0x')),
    chunk('iCCP', Buffer.from('p\0\0x')),
    chunk('tIME', Buffer.alloc(7)),
  ];
  const trns = chunk('tRNS', Buffer.from([0, 0]));
  const p = sanitizeImage(
    Buffer.concat([png(text, exifChunk, ...others, trns), Buffer.from('trailing')]),
    { maxBytes: MAX },
  );
  assert.ok(p.ok);
  for (const needle of ['tEXt', 'eXIf', 'zTXt', 'iTXt', 'iCCP', 'tIME', 'secret place', 'trailing']) {
    assert.equal(p.bytes.includes(needle), false, needle);
  }
  assert.deepEqual(p.bytes, Buffer.concat([PNG_SIGNATURE, IHDR, GAMA, trns, IDAT, IEND]));
});

test('sanitizeImage rejects GIF, WebP, executable and text bytes', async () => {
  const sanitizeImage = await load();
  const samples = [
    Buffer.from('GIF89a\x01\0\x01\0\0\0\0;', 'latin1'),
    Buffer.concat([Buffer.from('RIFF'), Buffer.from([4, 0, 0, 0]), Buffer.from('WEBP')]),
    Buffer.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]),
    Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]),
    Buffer.from('hello, not an image'),
    Buffer.alloc(0),
  ];
  for (const sample of samples) {
    assert.deepEqual(sanitizeImage(sample, { maxBytes: MAX }), UNSUPPORTED);
  }
});

test('sanitizeImage rejects a declared type that disagrees with the signature', async () => {
  const sanitizeImage = await load();
  assert.deepEqual(sanitizeImage(jpeg(), { maxBytes: MAX, declaredType: 'image/png' }), UNSUPPORTED);
  assert.deepEqual(sanitizeImage(png(), { maxBytes: MAX, declaredType: 'image/jpeg' }), UNSUPPORTED);
  assert.deepEqual(sanitizeImage(png(), { maxBytes: MAX, declaredType: 'image/gif' }), UNSUPPORTED);
  assert.ok(sanitizeImage(jpeg(), { maxBytes: MAX, declaredType: 'image/jpeg' }).ok);
});

test('sanitizeImage rejects truncated or corrupt files', async () => {
  const sanitizeImage = await load();
  const options = { maxBytes: MAX };
  const good = jpeg();
  assert.deepEqual(sanitizeImage(good.subarray(0, good.length - 2), options), UNSUPPORTED);
  assert.deepEqual(sanitizeImage(good.subarray(0, 10), options), UNSUPPORTED);
  assert.deepEqual(sanitizeImage(Buffer.from([0xff, 0xd8, 0xff]), options), UNSUPPORTED);
  const overrun = Buffer.concat([SOI, Buffer.from([0xff, 0xe0, 0xff, 0xff, 0]), EOI]);
  assert.deepEqual(sanitizeImage(overrun, options), UNSUPPORTED);
  assert.deepEqual(sanitizeImage(Buffer.concat([SOI, JFIF, EOI]), options), UNSUPPORTED);

  const goodPng = png();
  assert.deepEqual(sanitizeImage(goodPng.subarray(0, goodPng.length - 1), options), UNSUPPORTED);
  assert.deepEqual(sanitizeImage(goodPng.subarray(0, 8), options), UNSUPPORTED);
  const badCrc = Buffer.from(goodPng);
  badCrc[goodPng.indexOf('IDAT') + 5] ^= 0xff;
  assert.deepEqual(sanitizeImage(badCrc, options), UNSUPPORTED);
  assert.deepEqual(sanitizeImage(Buffer.concat([PNG_SIGNATURE, GAMA, IHDR, IDAT, IEND]), options), UNSUPPORTED);
  assert.deepEqual(sanitizeImage(Buffer.concat([PNG_SIGNATURE, IHDR, IDAT]), options), UNSUPPORTED);
  const hugeLength = Buffer.from(IDAT);
  hugeLength.writeUInt32BE(0xffffffff, 0);
  assert.deepEqual(sanitizeImage(Buffer.concat([PNG_SIGNATURE, IHDR, hugeLength, IEND]), options), UNSUPPORTED);
});

test('sanitizeImage keeps restart-interval JPEG scan data intact', async () => {
  const sanitizeImage = await load();
  const comment = segment(0xfe, Buffer.from('drop me'));
  const result = sanitizeImage(jpeg(comment), { maxBytes: MAX });
  assert.ok(result.ok);
  assert.ok(result.bytes.includes(DRI));
  assert.ok(result.bytes.includes(SCAN));
  assert.deepEqual(result.bytes, jpeg());
  // A second scan after the first (progressive style) is kept too.
  const twoScans = Buffer.concat([SOI, JFIF, DQT, SOF, DHT, DRI, SOS, SCAN, DHT, SOS, SCAN, EOI]);
  const again = sanitizeImage(twoScans, { maxBytes: MAX });
  assert.ok(again.ok);
  assert.deepEqual(again.bytes, twoScans);
});

test('sanitizeImage enforces the byte limit exactly', async () => {
  const sanitizeImage = await load();
  const image = png();
  assert.ok(sanitizeImage(image, { maxBytes: image.length }).ok);
  assert.deepEqual(sanitizeImage(image, { maxBytes: image.length - 1 }), { ok: false, reason: 'too_large' });
  assert.deepEqual(sanitizeImage(Buffer.alloc(11, 0x41), { maxBytes: 10 }), { ok: false, reason: 'too_large' });
});
