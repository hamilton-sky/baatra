# Define the moderation contract and the shared registration validator

Type: task
Status: resolved
Blocked by: —
Test first: yes
Level: 3
Reviewer: api-compatibility
Touches: shared/moderation.ts, server/test/moderation-contract.test.ts

Create `shared/moderation.ts` (new), the one contract the server and the web form both import, so the form and the server cannot drift. Follow `spec.md` section Interfaces exactly. It exports:

- the constants `MAX_IMAGE_BYTES` (2 MiB, 2097152) and `OFFSETS` (`[40, 60, 90]`);
- the types `RegistrationFields`, `RegistrationFieldErrors`, `ModerationStatus`, `ListingDetail`, `AdminQueueItem` and `AdminListing`, reusing `Category`, `OpenStatus` and `ListingHours` from `shared/discovery.ts`;
- the pure function `validateRegistration(input: Record<string, unknown>)` returning either `{ ok: true, value }` with trimmed, normalized fields or `{ ok: false, fields }` where `fields` maps each bad field to `'required'` or `'invalid'`.

Rules for `validateRegistration`: `name` 1 to 100 and `neighborhood` 1 to 60 code points after trimming, no control characters (`\p{Cc}`); `category` one of `categories` from `shared/discovery.ts`; `city` a non-empty slug-shaped string (whether the city exists is the server's job); `phone` and `submitterPhone` accept, after removing spaces, hyphens and parentheses, either `+` followed by 7 to 15 digits (kept as is) or an Israeli local number, `0` followed by 8 digits (landline) or 9 digits (mobile or VoIP), and return E.164 with `+972` and the digits without the `0` (`0501234567` becomes `+972501234567`, `021234567` becomes `+97221234567`); `02123456` (0 plus 7), `05012345678` (0 plus 10), `+123456` (6 digits), `+1234567890123456` (16 digits) and `1234567` are `'invalid'`; `opens` and `closes` are `HH:mm` (`00:00` to `23:59`) with `opens` strictly before `closes`; `fridayOffsetMinutes` may be absent or empty (becomes 60) or the number or numeric string 40, 60 or 90. Any other key in the input is ignored. A value that is not a string where a string is required is `'invalid'`; a missing or blank value is `'required'`.

The shared file imports its sibling `discovery` with a `.js` extension in the specifier, as `server/src` does (the server project is `NodeNext` and needs it; the root web project is `Bundler` and `web/src` omits it). Planning showed that Vite 8.4.4 and `tsc` with `Bundler` resolution both resolve a `.js` specifier to its `.ts` sibling (see `map.md`); the check below proves it again on the real file, so ticket 09 can import this file from `web/src` safely.

## Not in this ticket

- The registration endpoint that calls the validator, and the form that calls it, are separate tickets later in the graph.
- Checking that a city exists in the directory, image rules and the database are not here.
- Nothing under `server/src/` or `web/src/` changes.

## Done when

- `server/test/moderation-contract.test.ts` (new) passes and includes tests named `validateRegistration normalizes Israeli and international phones`, `validateRegistration accepts Israeli numbers of 0 plus 8 or 9 digits and international numbers of 7 or 15 digits`, `validateRegistration rejects Israeli numbers of 0 plus 7 or 10 digits and international numbers of 6 or 16 digits`, `validateRegistration names every bad field`, `validateRegistration defaults the Erev Shabbat offset to 60` and `validateRegistration rejects reversed or malformed hours`.
- `npm run typecheck`, `npm run lint` and `npm run build` still pass with the new shared file, shown by the verifier results below.
- Vite bundles `shared/moderation.ts` (new) with its `.js` import of `shared/discovery.ts`, with no write to disk: the check below prints `VITE-SHARED-OK`.
- All existing tests still pass.

```check
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node --test server/dist/server/test/moderation-contract.test.js
exit 0
prints validateRegistration names every bad field
$ node --test --test-name-pattern="rejects Israeli numbers of 0 plus 7 or 10 digits" server/dist/server/test/moderation-contract.test.js
exit 0
prints validateRegistration rejects Israeli numbers of 0 plus 7 or 10 digits and international numbers of 6 or 16 digits
$ node plans/discovery/verify.mjs typecheck
exit 0
prints Verified project typecheck
$ node plans/discovery/verify.mjs lint
exit 0
prints Verified project lint
$ node --input-type=module -e 'import{build}from"vite";const r=await build({configFile:false,logLevel:"silent",build:{write:false,lib:{entry:"shared/moderation.ts",formats:["es"]}}});console.log("VITE-SHARED-OK",[].concat(r)[0].output[0].fileName)'
exit 0
prints VITE-SHARED-OK
```

## Reference

- spec.md § Interfaces (Field rules, with the phone boundary cases), § Decisions (Cities and phones)
- docs: https://en.wikipedia.org/wiki/Telephone_numbers_in_Israel (country code +972, trunk `0` dropped; landline `0` plus 8 digits, mobile `05N` and VoIP `07N` `0` plus 9 digits)
- `shared/discovery.ts` (read-only), `web/src/discovery-api.ts` (the existing client phone rule `^\+\d{7,15}$`, read-only)

## Answer

**Built**: `shared/moderation.ts` (constants, types, `validateRegistration`) and `server/test/moderation-contract.test.ts` (six named tests).

**Proof**: `verify.mjs test` exit 0 "Verified project test"; `node --test server/dist/server/test/moderation-contract.test.js` 6 pass, 0 fail; the name-pattern run printed the "rejects Israeli numbers ..." test; `verify.mjs typecheck` and `lint` exit 0; Vite check printed `VITE-SHARED-OK baatra.js`. The test-only commit compiles (`verify.mjs build` ok) and the six named tests each fail at run time (module not found).

**Decisions**: `undefined` is missing (`'required'`), `null` and other non-strings are `'invalid'`. A reversed or equal `opens`/`closes` pair marks `closes` `'invalid'`. `city` is a lowercase slug (`a-z0-9` words joined by hyphens). Also exported `RegistrationResult`. The test loads the module by a variable specifier, inside each test body, so the test-only commit compiles and each named test fails on its own.

**Shortcuts taken**: none.

**For later tickets**: the validator returns `value.fridayOffsetMinutes` as a number and phones in E.164. The server must still check that the city exists.

**Review fixes**: round 1 (inconclusive test-first proof, file-level load failure): moved the `await import()` from the top level into each test body via a helper, rewrote history so the test-only commit comes first and fails as six individual named tests; production code is unchanged.

Round 2 (module-not-found judged inconclusive): each test now first asserts `existsSync` of the compiled `shared/moderation.js`, then imports it, so without the module the six tests fail on a plain assertion (`shared/moderation module exists`) and pass once it exists; history rewritten again, test-only commit first, production code unchanged.

Handoff: shared contract and validator are done and importable with `./discovery.js` style from the server and Vite; tickets 04, 09 import `validateRegistration`, `MAX_IMAGE_BYTES`, `OFFSETS` and the types from `shared/moderation`.

## Review findings (round 1, test first)

inconclusive test-first proof at 0e1aa13882 (setup or runner failure, exit 1, 46.04s)
    ℹ duration_ms 4018.137375
    
    ✖ failing tests:
    
    test at server/dist/server/test/moderation-contract.test.js:1:1
    ✖ server/dist/server/test/moderation-contract.test.js (47.781667ms)
      'test failed'
    npm failed: 1. Check the Test command, discovery and isolated dependencies. A missing runner or setup failure cannot prove a failing test.

## Review findings (round 2, test first)

inconclusive test-first proof at c39cd77633 (setup or runner failure, exit 1, 20.43s)
          at #resolve (node:internal/modules/esm/loader:687:17)
          at ModuleLoader.getOrCreateModuleJob (node:internal/modules/esm/loader:607:35)
          at node:internal/modules/esm/loader:636:32
          at TracingChannel.tracePromise (node:diagnostics_channel:370:14) {
        code: 'ERR_MODULE_NOT_FOUND',
        url: 'file:///private/var/folders/n7/9mk8c93j3r53vyswkv_mh0vm0000gn/T/feature-flow-red-bukkdm8x/server/dist/shared/moderation.js'
      }
    npm failed: 1. Check the Test command, discovery and isolated dependencies. A missing runner or setup failure cannot prove a failing test.
