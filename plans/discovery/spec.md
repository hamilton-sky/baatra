# Discovery — Spec

## Problem

Residents need to find approved businesses by city and call them. Baatra has design documentation at da9c571 and no runnable application on this branch.

## Goal and the bar

Deliver Stories 2.1 and 2.2 and the local runtime portion of Story 1.1. Run the commands in commands.md, then require nine named results from the standalone acceptance runner and independently observe the same-origin app in Chromium. See map.md for the pass result.

## Acceptance criteria

### Local runtime

- **local-runtime** — A clean install builds React with Vite and Tailwind and a NestJS server. Starting the build binds loopback, serves the page and its API on one origin, exposes no credentials or raw JSON data file, and produces no external requests. The browser sees `lang=he`, `dir=rtl`, and client-rendered results.

### Search API

- **filtered-search** — City is required. Supplied category, keyword and Open Now filters intersect. An approved correct-city match exposes only public fields. Unapproved and other-city records stay out. Known city with no matches returns HTTP 200 plus an empty list. Missing, unknown, malformed and duplicate filter inputs return 400.
- **israel-hours** — Server time is resolved once per request in Asia/Jerusalem. Opening is inclusive and closing is exclusive. Friday closing is the earlier of scheduled closing and computed sunset minus the listing's 40, 60 or 90 minute offset, with 60 by default. Verify seasonal and timezone boundaries, exact closing, and sunset failure. On a sunset failure the unfiltered approved record remains with ordinary hours and unavailable closing/status, and Open Now excludes it.
- **city-data-reload** — Replace an isolated fixture with a valid file adding a city and approved listing. The next cities and search requests reflect the addition without process restart. Reload the same running app in Chromium, observe the added city as a real selector option, select it and verify the added listing renders. Invalid coordinates and malformed files fail closed with a controlled error and never leak raw data.

### Browser discovery

- **city-first** — The city selector precedes the category and keyword controls, offers no implicit first-city selection, and restores only a valid choice on same-session reload. All five individually labeled categories use distinct icons. Blank homepage needs at most the city list call. A stale stored city prompts for a choice again.
- **visual-results** — Visual is the default, with responsive masonry cards of varying heights, original local storefront illustrations, isolated mixed text, neighborhood, hours, open status and a real `tel:` link containing a synthetic number. Keyboard order follows reading order.
- **economic-results** — Switching modes keeps city, category, keyword and Open Now, without making a search request. After Economic mode is selected, new results cause zero image requests. At 320px the text table fits 8px gutters without horizontal page overflow, wraps text and has exactly five scoped headers in RTL reading order עסק / קטגוריה / מצב / מיקום / פעולה, with a 44px-high call target.
- **resilient-search** — Loading, empty and failure have distinct native Hebrew messages in a persistent live region. Retry keeps filters, and stale results cannot overwrite a newer search. Malformed JSON or an unexpected response shape uses the retryable error state. Keyboard-operable controls show focus, controls have 44×44px targets, and the base font is at least 16px.
- **local-performance** — On the locked synthetic fixture, each settled search sends one API request without dependent API requests. Its local response completes under 1 second and visible results under 2 seconds. Measure raw request and action-to-visible durations in a real Chromium run against the built app. Compare using bounded waits and report the measured values.

## Scope

In scope is the same-origin local platform, synthetic data, homepage and discovery results. Launch work remains pending, including Supabase and migrations, owner/admin accounts, tracking and opt-in, paid services, Epic 2.5 public prerender and SEO metadata delivery, live hosting and Netfree launch checks. The Next.js benchmark remains historical. The orchestrator owns authorized integration to main and the local preview after verification. Builders never push.

## Happy path

Open /, choose בני ברק, choose אוכל and optionally enter a keyword. Inspect the matching local card, switch to the compact view, and inspect the חיוג link without dialing it.

## Design

React fetches relative NestJS endpoints. Nest reads and validates one JSON snapshot per request and projects only approved records. An invalid query receives 400. An unreadable or invalid snapshot receives a generic 503. The web client preserves the current controls and lets the resident retry. Isolate server and web under independent directories sharing only contract types.

### Decisions

Grouping: stories The server and browser stories each have stable shared contracts and a two-ticket checkpoint within their own lane.
- Choose a single locked npm package and sibling source directories over workspaces. The local app has one runtime entry and no need for separate package publishing.
- Re-read a single JSON snapshot over in-memory cache, watcher or database. Changes take effect on the next read, validation stays central, and the fixture is small. README teaches atomic local replacement.
- Prefer standard URLSearchParams and native fetch, sessionStorage, HTML controls and Intl date parts to adding parsing, routing, state and timezone libraries. Use @hebcal/core locally for solar calculation and an injected test clock, with no browser clock authority.
- Use responsive masonry with measured card heights and sparse CSS grid row placement in DOM order. Keep one column on narrow screens and fill columns using each card’s measured row span. Avoid dense backfilling and CSS columns. Test nonuniform card heights at a two-column viewport, visually staggered starts, and browser keyboard order against RTL DOM order.
- Strict server story review covers both untrusted API inputs and the approved-only projection. Light web story review covers the ordinary UI code. Bootstrap is serial for lockfile and interface ownership, and final evidence is serial because it consumes both stories. The first parallel starts are server and web after bootstrap.
- Drop independent design system, database/bootstrap adapters, network sunset fallback, e2e framework duplication and any historical code port. Their cost adds no verification of this slice. Keep one calendar adapter used throughout so the Friday rules can be tested centrally.

## Interfaces

- `npm ci`, `npm run build`, `npm start`. Default loopback port 3000; `PORT=0` asks the OS for a free port and the server announces the bound URL. `DIRECTORY_FILE` overrides the on-disk server fixture at process start, including for isolated acceptance runs. No production clock switch or query parameter.
- `GET /` returns the RTL shell. `GET /api/cities` returns `{cities:[{id,name}]}` in fixture order. City IDs are lowercase ASCII slugs. Reload fetches a fresh city list.
- `GET /api/search?city=bnei-brak&category=food&q=Atlas&openNow=true` returns `{results:[{id,name,category,neighborhood,cityName,phone,illustration,status,hours}]}`. Stable order is fixture order. Categories are `food`, `fashion`, `professionals`, `home-services`, `education`. Status is `open`, `closed` or `unavailable`. Hours are Israel-local for the current day as `{opens:"HH:mm"|null,closes:"HH:mm"|null,fridayClosingAvailable:boolean|null}`; null Friday availability on other days. A failed Friday sunset keeps the scheduled hours in the payload with availability false.
- Optional `openNow` is `true` or `false`. Optional `q` is trimmed, from 1 through 100 characters, free of controls, matched by case-insensitive Unicode-normalized substring against business name and neighborhood. Optional category must be a listed ID. Reject unknown keys, duplicates, malformed encoding, empty supplied values, and unknown city/category using `{error:"invalid_search"}` at 400. Snapshot error is `{error:"directory_unavailable"}` at 503. Return cache-control no-store for directory APIs. Illustration is a local allowlisted key mapped by the browser, never a URL from records.
- `server/data/directory.json` is server-only. Shape `{cities:[{id,name,latitude,longitude}],listings:[{id,name,category,city,neighborhood,phone,illustration,approval,hours,fridayOffsetMinutes?}]}`. Validate unique IDs, references, fields, finite latitude and longitude in range, status enum approved/pending/rejected, an allowlisted illustration, synthetic phone syntax and a single same-day interval for an open day. `hours` is an object keyed by ISO weekday numbers 1–7, with `{opens,closes}` or omitted for closed. Reject reversed or overlapping-midnight intervals. Missing Friday offset means 60.
- Fixture cities in order: `bnei-brak` בני ברק (32.083, 34.834) and `jerusalem` ירושלים (31.778, 35.235). For all records Monday–Friday are 08:00–22:00 unless stated, Saturday and Sunday are closed. Use the category key as the illustration key. All IDs, contact numbers and names are synthetic. Never dial these links.

| ID | Name | City | Category | Neighborhood | Telephone | Approval | Friday offset or schedule |
|---|---|---|---|---|---|---|---|
| atlas-bakery | מאפיית Atlas | bnei-brak | food | מרכז | +15550100101 | approved | omitted, defaults to 60 |
| button-studio | סטודיו כפתור | bnei-brak | fashion | מערב | +15550100102 | approved | 40 |
| atlas-jerusalem | מאפיית Atlas ירושלים | jerusalem | food | מרכז | +15550100103 | approved | 90 |
| atlas-pending | מאפיית Atlas בהמתנה | bnei-brak | food | מרכז | +15550100104 | pending | 60 |
| atlas-rejected | מאפיית Atlas נדחתה | bnei-brak | food | מרכז | +15550100105 | rejected | 60 |
| noon-deli | מעדניית צהריים | bnei-brak | food | מזרח | +15550100106 | approved | 40, Friday 08:00–13:00 |

- Friday test civil dates are 2026-06-12 and 2026-01-09. Independently derive the expected sunset instant S from the locked library and the specified civil date and fixture city. For the 40, 60 and 90 listings, assert open at S minus its offset minus one second and closed at S minus its offset exactly. Also assert scheduled-close-wins for noon-deli at 12:59:59 and 13:00 Israel local on 2026-06-12, and opening at 08:00 versus 07:59:59. Repeat with a non-Israel process timezone and a UTC date differing from the Israel civil date, e.g. 2026-06-11T22:30:00Z. Inject a failed sunset for Friday and assert the specified fallback. For filtering, Bnei Brak with food and Atlas yields only atlas-bakery; Jerusalem with the same filters yields only atlas-jerusalem. Bnei Brak with fashion and Atlas yields no results.
- Test-only server seam: `server/src/main.ts` remains the production launcher. Import `createDirectoryApp(options)` from `server/src/directory-app.ts`, or its compiled path `server/dist/server/src/directory-app.js` from the repository root, with `{directoryFile: string, now?: () => Date, sunset?: (city: {latitude:number, longitude:number}, day: {year:number, month:number, day:number}) => Date}`. It returns a configured, not-yet-listening Nest application. Tests may bind it on loopback port 0, use fetch against actual routes and close it after each scenario. Invalid or throwing sunset results exercise fallback. The production entry provides the data path and real defaults; no HTTP route or environment variable alters time or sunset behavior.
- Reload acceptance adds `modiin` מודיעין (31.898, 35.010) and approved food listing `modiin-bakery` מאפיית מודיעין, neighborhood מרכז, +15550100107, the same base schedule, illustration food, default offset. Replace the isolated file atomically, keep the same server PID and origin, verify both APIs and use Chromium to select and display it.
- Exact app paths for pre-app evidence are `server/src/main.ts`, `server/src/directory.service.ts`, `server/src/directory.data.ts`, `server/src/israel-hours.ts`, `server/data/directory.json`, `web/index.html`, `web/src/App.tsx`, `web/src/Results.tsx` and `package.json`. Acceptance root is `plans/discovery/acceptance/`, entry `run.mjs` and tests by criterion ID. Pre-app, assert absence of the specific required artifacts independently for every ID and print evidence per ID. Use package and server start for local-runtime, App for city-first and resilient-search, directory service for filtered-search, Results for both results modes, the hours module for israel-hours, the fixture and loader for city-data-reload, and shell plus the directory service for local-performance. Test the actual filesystem in the exact approved docs-only state. After scaffold, test israel-hours through the Nest service or a live Nest test application with a server-internal test clock provider, using the locked @hebcal/core for the true sunset case and a test-only seam for a calculation failure. Keep the browser acceptance on the normal built app for all browser scenarios. Once scaffold begins require operational runtime, successful browser setup and real assertions. HTTP 500, broken startup or readiness, dependency/browser failure, malformed harness output, skipped checks, timeout or contradictory evidence are verification errors, never product-red results. Test runner must keep the test gate separate from this suite, emit exactly one FLOW-VERIFICATION JSON record with status, failure_type, executed, passed, failed, skipped and errors, and exactly one FLOW-ACCEPTANCE JSON record with passed and failed ID arrays. Report one final outcome per ID, even when a criterion exercises multiple cases. Product-red has status failed and failure_type product. Green has status passed and failure_type null. Exit nonzero for failures or errors.

## Risks

- Separate process setup from product assertions and use a fresh Chromium context per scenario. Simulate retry/error/out-of-order scenarios in a controlled browser route and prove the normal path against the actual API.
- Test sunset boundaries using the locked library and a controlled time provided only in tests. Include differing scheduled and sunset limits and avoid dependence on the workstation's timezone.
- Print targeted server/web results both at the intermediate checkpoint and before story review. No fake mocks as production defaults.

## UI

Ivory background, white cards, ink-blue text, teal actions and restrained coral. Use native Hebrew, bidi isolation and CSS logical spacing. In Economic mode save data by rendering the table without artwork.

### Choose a city

```
┌────────────────────────────────┐
│ באתרא                          │
│ העיר שלי [ בחירת עיר       ▾ ] │
│ בחרו עיר כדי להתחיל בחיפוש     │
└────────────────────────────────┘
```

### Visual results

```
┌────────────────────────────────┐
│ העיר שלי [ בני ברק          ▾ ]│
│ חיפוש [ Atlas_______________ ]│
│ אוכל  אופנה  מקצוע  בית  חינוך │
│ [ פתוח עכשיו ] [ תצוגה חסכונית ]│
│ איור מאפייה                    │
│ מאפיית Atlas · מרכז            │
│ 08:00–22:00           [ חיוג ] │
└────────────────────────────────┘
```

### Economic results

```
┌────────────────────────────────┐
│ עסק     קטגוריה מצב מיקום פעולה │
│ מאפיית  אוכל    פתוח מרכז חיוג  │
│ Atlas                          │
└────────────────────────────────┘
```

### Loading, empty and error

```
┌────────────────────────────────┐
│ מחפשים עסקים…                  │
└────────────────────────────────┘
┌────────────────────────────────┐
│ לא נמצאו עסקים מתאימים          │
└────────────────────────────────┘
┌────────────────────────────────┐
│ לא הצלחנו לטעון את התוצאות      │
│ [ ניסיון חוזר ]                 │
└────────────────────────────────┘
```
