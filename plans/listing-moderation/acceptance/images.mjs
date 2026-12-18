// Synthetic images for the acceptance tests. Built here, outside the product code.
import {crc32} from 'node:zlib';

export const MAX_IMAGE_BYTES = 2097152;

const JPEG_B64 = '/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAbEAEAAAcAAAAAAAAAAAAAAAAAFSUyUmWCkv/EABUBAQEAAAAAAAAAAAAAAAAAAAYI/8QAJBEAAAMHBAMAAAAAAAAAAAAAAQIRAAMSEyEiIwQFFEEVQlH/2gAMAwEAAhEDEQA/AIGRQLJb380gAur1fLl4ykgKBbQRU9jfTD2PbVrtW1eKn53j2a8M8yGigiSwlAhdlS0tUUat/9k=';
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAOklEQVR4AayNwQkAMAgDgyu5U53JztSd2ldE+tCPwiGEC5GjeisEzYVgy5FhLwQG/x8UfBsynGonHgAAAP//5AwARQAAAAZJREFUAwA2kh2Z6wrncQAAAABJRU5ErkJggg==';

/** Marker segments of a JPEG up to its SOS. */
export function jpegSegments(bytes) {
  const out = [];
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return out;
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    const length = bytes.readUInt16BE(at + 2);
    out.push({marker, start: at, end: at + 2 + length});
    if (marker === 0xda) break;
    at += 2 + length;
  }
  return out;
}

/** Chunks of a PNG. */
export function pngChunks(bytes) {
  const out = [];
  let at = 8;
  while (at + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(at);
    out.push({type: bytes.toString('latin1', at + 4, at + 8), start: at, end: at + 12 + length});
    at += 12 + length;
  }
  return out;
}

function stripJpegApps(bytes, keep) {
  const parts = [bytes.subarray(0, 2)];
  const segments = jpegSegments(bytes);
  for (const {marker, start, end} of segments) {
    if (marker >= 0xe0 && marker <= 0xef && !keep.includes(marker)) continue;
    parts.push(bytes.subarray(start, end));
  }
  parts.push(bytes.subarray(segments.at(-1).end));
  return Buffer.concat(parts);
}

const baseJpeg = stripJpegApps(Buffer.from(JPEG_B64, 'base64'), [0xe0]);
const basePng = Buffer.from(PNG_B64, 'base64');

function segment(marker, payload) {
  const head = Buffer.alloc(4);
  head[0] = 0xff; head[1] = marker; head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}

/** Comment-segment padding that makes the file exactly `size` bytes (size must leave at least 4). */
function jpegPadding(need) {
  const parts = [];
  while (need > 0) {
    let take = Math.min(need, 65537);
    if (need - take > 0 && need - take < 4) take = need - 4;
    parts.push(segment(0xfe, Buffer.alloc(take - 4)));
    need -= take;
  }
  return parts;
}

export const SECRET = 'SECRET-METADATA-48.8584N-2.2945E';

/** A decodable JPEG. `metadata` plants EXIF with GPS, XMP and a comment. `size` pads to an exact length. */
export function makeJpeg({metadata = false, size} = {}) {
  const planted = [];
  if (metadata) {
    planted.push(
      segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0MM\0*', 'latin1'), Buffer.from('GPSLatitude ' + SECRET)])),
      segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>' + SECRET + '</x:xmpmeta>')),
      segment(0xfe, Buffer.from('comment ' + SECRET)),
    );
  }
  const head = baseJpeg.subarray(0, 2);
  const rest = baseJpeg.subarray(2);
  let file = Buffer.concat([head, ...planted, rest]);
  if (size) file = Buffer.concat([head, ...planted, ...jpegPadding(size - file.length), rest]);
  return file;
}

/** A decodable PNG. `metadata` plants tEXt, zTXt, iTXt and eXIf chunks. `size` pads to an exact length. */
export function makePng({metadata = false, size} = {}) {
  const chunks = pngChunks(basePng);
  const ihdr = basePng.subarray(chunks[0].start, chunks[0].end);
  const rest = basePng.subarray(chunks[1].start);
  const planted = [];
  if (metadata) {
    planted.push(
      chunk('tEXt', Buffer.from('Comment\0' + SECRET)),
      chunk('zTXt', Buffer.from('Description\0\0' + SECRET)),
      chunk('iTXt', Buffer.from('XML:com.adobe.xmp\0\0\0\0\0' + SECRET)),
      chunk('eXIf', Buffer.from('MM\0*GPS ' + SECRET)),
    );
  }
  let file = Buffer.concat([basePng.subarray(0, 8), ihdr, ...planted, rest]);
  if (size) {
    const pad = chunk('tEXt', Buffer.alloc(size - file.length - 12));
    file = Buffer.concat([basePng.subarray(0, 8), ihdr, ...planted, pad, rest]);
  }
  return file;
}

export const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
export const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x1a, 0, 0, 0]), Buffer.from('WEBPVP8L'), Buffer.alloc(20)]);
export const EXECUTABLE = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64, 1)]);
export const TEXT = Buffer.from('this is plain text, not an image\n');

/** What metadata remains: names of JPEG APP/COM segments (other than JFIF and Adobe) or PNG text chunks. */
export function metadataLeft(bytes) {
  const found = [];
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (const {marker} of jpegSegments(bytes)) {
      if (marker === 0xfe) found.push('COM');
      if (marker >= 0xe1 && marker <= 0xef && marker !== 0xee) found.push('APP' + (marker - 0xe0));
    }
  } else if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    for (const {type} of pngChunks(bytes)) if (['tEXt', 'zTXt', 'iTXt', 'eXIf'].includes(type)) found.push(type);
  }
  if (bytes.includes(Buffer.from('SECRET-METADATA'))) found.push('planted-text');
  if (bytes.includes(Buffer.from('Exif'))) found.push('Exif');
  return found;
}

export function isJpeg(bytes) {
  const segments = jpegSegments(bytes);
  return bytes[0] === 0xff && bytes[1] === 0xd8 && segments.at(-1)?.marker === 0xda &&
    bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
}

export function isPng(bytes) {
  const chunks = pngChunks(bytes);
  return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) &&
    chunks[0]?.type === 'IHDR' && chunks.at(-1)?.type === 'IEND' && chunks.some(c => c.type === 'IDAT');
}
