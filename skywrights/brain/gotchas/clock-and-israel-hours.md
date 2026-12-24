---
type: gotcha
title: The clock, Israel time and Erev Shabbat closing
description: Read before you touch opening hours, Open Now, sunset, timers or anything that reads the current time.
files: server/src/israel-hours.ts; server/src/directory.service.ts; server/src/notifications/dispatcher.ts; server/test/israel-hours.test.ts; web/src/pages/Admin.tsx
sources: plans/discovery/spec.md; plans/discovery/learnings.md; plans/listing-moderation/spec.md; plans/listing-moderation/followups.md; server/test/israel-hours.test.ts
---
One clock read per search. `server/test/israel-hours.test.ts` counts calls to the
injected `now` and expects exactly one per search request. Anything new on the search
path that reads the time breaks it. This is why the notification dispatcher calls
`hasUndelivered()` (no clock) first and reads the clock only when an intent waits
(listing-moderation spec, Notifications).

Time comes only from `options.now` (default real time). There is no query parameter,
env var or route that changes the time in production (discovery spec). Tests inject
a fixed or mutable clock and a fake `sunset`.

Israel rules (discovery spec, israel-hours):
- The civil date and weekday are taken in `Asia/Jerusalem`, never the host zone.
  Tests repeat cases with a non-Israel process timezone and a UTC date that differs
  from the Israel date (for example 2026-06-11T22:30Z is Friday in Israel).
- Opening is inclusive, closing is exclusive.
- Friday closing = the earlier of the scheduled close and sunset minus the listing's
  offset (40, 60 or 90 minutes; missing means 60).
- If sunset cannot be computed, search keeps the scheduled hours, status
  `unavailable`, `fridayClosingAvailable: false`, and Open Now leaves it out.
  Detail still shows static hours.

Hebcal trap (discovery learnings 03): the `Zmanim` constructor reads the host-local
year, month and day of its `Date`. Pass host-local noon of the already resolved Israel
date (`new Date(year, month - 1, day, 12)`), or the host timezone shifts the day.
`fridaySunset` also rejects a sunset that falls on another civil date.

Registered listings have one interval for days 7 and 1-5 and no Saturday; fixture
listings have a weekday map. Both go through the same `hoursForSearch`.
The default offset 60 is written in two places (`israel-hours.ts` and
`directory.service.ts` `detail()`), and followups 06 notes they can drift.

Admin queue times are shown as 24-hour `HH:mm` in Asia/Jerusalem with `hourCycle: 'h23'`
(06:00Z is 09:00 in summer, 08:00 in winter; 21:05Z summer is 00:05, never 24:05).
