---
type: area
title: Shared contract (shared/)
description: Read before you change a type or a validation rule used by both server and web.
files: shared/discovery.ts; shared/moderation.ts
sources: plans/listing-moderation/spec.md; plans/listing-moderation/map.md; plans/discovery/spec.md; plans/listing-moderation/followups.md
---
`shared/` holds the only code both sides import: the API types and the pure
registration validator. Server and web are otherwise separate folders
(discovery spec: "Isolate server and web under independent directories sharing only contract types").

What lives where:
- `discovery.ts`: categories (`food`, `fashion`, `professionals`, `home-services`,
  `education`), city and search result types, open status, hours.
- `moderation.ts`: registration fields and errors, statuses, `ListingDetail`,
  admin queue and listing types, `MAX_IMAGE_BYTES` (2 MiB = 2097152), `OFFSETS`
  (40, 60, 90) and `validateRegistration`, run by both the form and the server.

Import style differs by side (map.md, planning check):
- Inside `shared/` and from `server/`, imports need the `.js` suffix, because
  `server/tsconfig.json` uses `NodeNext`.
- `web/` imports `shared/...` without a suffix (root `tsconfig.json` is `Bundler`).
  Vite resolves `./x.js` to `x.ts`, so `.js` inside shared is fine for the web build too.

Contract rules worth knowing before an edit:
- The search result has exactly nine keys and tests pin them
  (`server/test/directory-search.test.ts`). Registered listings are mapped to the
  same shape, not extended.
- `shared/` is on the `Shared:` line of the plan commands, so in a ticket run a
  change there is built alone, before other lanes.
- `shared/moderation.ts` is Protected in `skywrights/commands.md`.
- Phone rules for registrations (`+` and 7-15 digits, or Israeli `0` plus 8 or 9 digits,
  stored as E.164) are not the fixture rule: fixture phones must match `+1555010xxxx`
  (`server/src/directory.data.ts`). Spec conflict 7 explains why both exist.
- Known loose ends in the validator are listed in followups.md under 01
  (offset accepts strings like `"6e1"`, no length cap on the city slug).
