import { crc32 } from 'node:zlib';

export type SanitizeResult =
  | { ok: true; type: 'image/jpeg' | 'image/png'; bytes: Buffer }
  | { ok: false; reason: 'too_large' | 'unsupported' };

const UNSUPPORTED = { ok: false, reason: 'unsupported' } as const;
const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_KEPT_CHUNKS = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'sRGB']);

/**
 * The one trust boundary for uploaded image bytes: sniffs the type from the signature,
 * parses the whole structure and rebuilds the file without metadata.
 */
export function sanitizeImage(
  bytes: Uint8Array,
  options: { maxBytes: number; declaredType?: string },
): SanitizeResult {
  if (bytes.length > options.maxBytes) return { ok: false, reason: 'too_large' };
  const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
  const type = data.subarray(0, 3).equals(JPEG_START)
    ? 'image/jpeg'
    : data.subarray(0, 8).equals(PNG_SIGNATURE)
      ? 'image/png'
      : null;
  if (type === null) return UNSUPPORTED;
  if (options.declaredType !== undefined && options.declaredType !== type) return UNSUPPORTED;
  const clean = type === 'image/jpeg' ? stripJpeg(data) : stripPng(data);
  return clean ? { ok: true, type, bytes: clean } : UNSUPPORTED;
}

function stripJpeg(data: Buffer): Buffer | null {
  const parts = [data.subarray(0, 2)];
  let at = 2;
  let sawScan = false;
  while (at + 2 <= data.length) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1];
    if (marker === 0xff) { // fill byte before a marker
      at += 1;
      continue;
    }
    if (marker === 0xd9) return sawScan ? Buffer.concat([...parts, data.subarray(at, at + 2)]) : null;
    // Standalone markers (TEM, RSTn, SOI) cannot start a segment here and 0x00 is not a marker.
    if (marker === 0x00 || marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) return null;
    if (at + 4 > data.length) return null;
    const end = at + 2 + data.readUInt16BE(at + 2);
    if (end < at + 4 || end > data.length) return null;
    const isApp = marker >= 0xe0 && marker <= 0xef;
    if (!(isApp && marker !== 0xe0 && marker !== 0xee) && marker !== 0xfe) {
      parts.push(data.subarray(at, end));
    }
    at = end;
    if (marker === 0xda) {
      sawScan = true;
      const scanEnd = endOfScan(data, at);
      parts.push(data.subarray(at, scanEnd));
      at = scanEnd;
    }
  }
  return null;
}

// Entropy-coded data runs to the next marker that is neither a stuffed FF00, a restart nor a fill byte.
function endOfScan(data: Buffer, from: number): number {
  let at = from;
  while (at + 1 < data.length) {
    if (data[at] !== 0xff) {
      at += 1;
      continue;
    }
    const next = data[at + 1];
    if (next === 0xff) at += 1;
    else if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) at += 2;
    else return at;
  }
  return data.length;
}

function stripPng(data: Buffer): Buffer | null {
  const parts = [data.subarray(0, 8)];
  let at = 8;
  let first = true;
  let sawData = false;
  while (at + 12 <= data.length) {
    const length = data.readUInt32BE(at);
    const end = at + 12 + length;
    if (end > data.length) return null;
    const type = data.toString('latin1', at + 4, at + 8);
    if (first !== (type === 'IHDR')) return null;
    first = false;
    if (data.readUInt32BE(end - 4) !== crc32(data.subarray(at + 4, end - 4))) return null;
    if (type === 'IDAT') sawData = true;
    if (PNG_KEPT_CHUNKS.has(type)) parts.push(data.subarray(at, end));
    if (type === 'IEND') return length === 0 && sawData ? Buffer.concat(parts) : null;
    at = end;
  }
  return null;
}
