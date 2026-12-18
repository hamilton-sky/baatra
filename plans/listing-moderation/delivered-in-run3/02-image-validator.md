# Add the upload image validator that strips metadata

Type: task
Status: resolved
Blocked by: —
Test first: yes
Level: 3
Builder: backend
Reviewer: security
Touches: server/src/moderation/image.ts, server/test/image.test.ts

Create `server/src/moderation/image.ts` (new) exporting `sanitizeImage(bytes: Uint8Array, options: { maxBytes: number, declaredType?: string })`. It returns `{ ok: true, type: 'image/jpeg' | 'image/png', bytes: Buffer }` or `{ ok: false, reason: 'too_large' | 'unsupported' }`. This is the single trust boundary for uploaded bytes (NFR-S7, FR3, privacy).

Rules: more than `maxBytes` is `too_large` (exactly `maxBytes` is allowed). The type comes only from the leading signature, never from a name or a client type: JPEG starts `FF D8 FF`, PNG starts `89 50 4E 47 0D 0A 1A 0A`; anything else (GIF, WebP, executables, text, empty input) is `unsupported`. When `declaredType` is given and differs from the sniffed type the result is `unsupported`. The function must parse the structure, not just the first bytes: a JPEG is a sequence of marker segments that must reach `FF D9`; a PNG is length-type-data-CRC chunks, `IHDR` first, `IEND` last, every CRC valid (use `zlib.crc32` from `node:zlib`) and no chunk running past the end. Truncated or malformed files are `unsupported`.

Privacy: the returned bytes are rebuilt without metadata. For JPEG, copy every marker segment unchanged (including quantization, Huffman, frame, restart-interval `DRI`, scan with its entropy-coded data and `RSTn`, and EOI) except: drop every `APPn` other than `APP0` (JFIF) and `APP14` (Adobe), and drop `COM`. EXIF and XMP live in `APP1`, the ICC profile in `APP2` and a Photoshop block in `APP13`, so all of them go. For PNG keep the critical chunks `IHDR`, `PLTE`, `IDAT`, `IEND` and the ancillary `tRNS`, `gAMA` and `sRGB`, and drop every other chunk, among them `eXIf`, `tEXt`, `zTXt`, `iTXt`, `iCCP` and `tIME`. Bytes after the end marker are dropped.

Tests build their images in code (a tiny valid JPEG, a tiny valid PNG, a JPEG with an `APP1` segment starting `Exif` with a GPS-like payload, a PNG with `tEXt` and `eXIf`), so there are no binary fixtures. Do not add a dependency.

## Not in this ticket

- The upload endpoint, multipart limits and the database store are separate tickets that call this function.
- No resizing, re-encoding or thumbnails; the image bytes are otherwise kept as sent.
- No SVG, GIF, WebP or HEIC support.

## Done when

- `server/test/image.test.ts` (new) passes with tests named `sanitizeImage accepts JPEG and PNG by signature`, `sanitizeImage strips EXIF, XMP, comment and text metadata`, `sanitizeImage rejects GIF, WebP, executable and text bytes`, `sanitizeImage rejects a declared type that disagrees with the signature`, `sanitizeImage rejects truncated or corrupt files`, `sanitizeImage keeps restart-interval JPEG scan data intact` and `sanitizeImage enforces the byte limit exactly`.
- The stripped JPEG output contains no `Exif` bytes and the stripped PNG contains no `tEXt` or `eXIf` chunk, asserted in the tests above.
- All existing tests still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/image.test.js
exit 0
prints sanitizeImage strips EXIF, XMP, comment and text metadata
```

## Reference

- spec.md § Decisions (Image storage and privacy), § Interfaces
- docs: https://docs.nestjs.com/techniques/file-upload (client MIME and file name are untrusted; magic number is the leading bytes only)
- docs: https://www.w3.org/TR/png-3/ (signature, chunk length, type, data and CRC over type and data, `IHDR` first, `IEND` last, critical versus ancillary chunks); the PNG CRC equals `zlib.crc32` over type plus data (checked locally on a real PNG, see `map.md`); docs: https://nodejs.org/docs/latest-v24.x/api/zlib.html
- docs: https://en.wikipedia.org/wiki/JPEG (marker codes, segment length counts itself, entropy-coded data after `SOS`) and https://exiftool.org/TagNames/JPEG.html (APP0 JFIF, APP1 EXIF and XMP, APP2 ICC, APP13 Photoshop, APP14 Adobe, COM)

## Answer

- **Built**: `server/src/moderation/image.ts` (new, `sanitizeImage`), `server/test/image.test.ts` (new, 7 tests).
- **Proof**: `node --test server/dist/server/test/image.test.js` -> 7 pass, 0 fail, including `sanitizeImage strips EXIF, XMP, comment and text metadata` (asserts no `Exif`/`tEXt`/`eXIf` bytes). `node plans/discovery/verify.mjs test` -> exit 0, `Verified project test`. `npm run lint` and `npm run typecheck` clean. Test-only commit 6416979 failed all 7 on the `module exists` assertion. Full suite left to the conductor's gate.
- **Decisions**: size check runs before sniffing; `declaredType` must equal the sniffed type exactly (no `image/jpg` alias). A JPEG must contain at least one SOS and a PNG at least one IDAT, otherwise `unsupported`. JPEG fill bytes (`FF FF`) between segments are dropped; scan data is copied verbatim up to the next real marker, so DRI, RSTn and multi-scan files are kept. PNG `IEND` must have length 0.
- **Shortcuts taken**: none. Pixel data is not decoded, so a structurally valid file with garbage entropy data is accepted.
- **For later tickets**: import `{ sanitizeImage }` from `server/src/moderation/image.js`; `maxBytes` is a parameter (pass `MAX_IMAGE_BYTES`); declared type must be the exact `image/jpeg` or `image/png`.
- **Handoff**: `sanitizeImage(bytes, { maxBytes, declaredType? })` is done and tested and returns `{ok,type,bytes:Buffer}` or `{ok:false,reason}`. Ticket 04 maps `too_large` to 413 and `unsupported` to 415.
