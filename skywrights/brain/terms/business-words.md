---
type: term
title: Business words and rules of Baatra
description: Read when a task uses a product word (Netfree, Erev Shabbat, economic mode, pending, submitter phone, FR or Story numbers) you are not sure of.
files: shared/discovery.ts; shared/moderation.ts; web/src/categories.tsx; server/data/directory.json
sources: Docs/bmad/prd.md; Docs/bmad/epics.md; Docs/Technical Specification.md; plans/discovery/spec.md; plans/listing-moderation/spec.md; README.md
---
Baatra (באתרא): a free, permanent business directory for the Haredi community in
Israel, in Hebrew, right to left (PRD Executive Summary).

Netfree / Etrog: filtering services for Haredi internet. Working through them is a
prerequisite, not a feature. In code it means: the browser calls only our server,
never an outside service (PRD Domain-Specific Requirements).

Business owner: registers a listing, on a phone, without an account.
Searcher / community member: picks a city and finds a business to call.
Admin / reviewer: a small internal team that approves or rejects every listing
(PRD Journeys 1, 3, 5).

Listing status: `pending` after registration (private: not in search, detail or
image routes), `approved` (public at once), `rejected` (private, with a required
reason sent to the owner). Only approved listings are ever public. The fixture also
uses `approval: approved | pending | rejected`. Rejection is final in the code today.

Business phone vs submitter phone: `phone` is public and dialed by searchers.
`submitterPhone` ("טלפון לעדכונים בוואטסאפ") receives WhatsApp-style updates and is
never in a public response (listing-moderation spec).

Notification intent: a queued message (`submitted`, `approved`, `rejected`) in the
outbox. "local-capture" means it was written to a table, not sent.

Erev Shabbat closing: on Friday a business closes at the earlier of its scheduled
close and sunset minus its own offset of 40, 60 or 90 minutes (FR10, FR31).
Computed with `@hebcal/core`, never typed in by hand.

Open Now: a server-side filter computed from static hours plus that Friday rule.

City: a slug id such as `bnei-brak` (בני ברק) or `jerusalem` (ירושלים) from
`directory.json`; new cities are a data change, not a code change.
Categories: `food` אוכל, `fashion` אופנה, `professionals` מקצוע,
`home-services` בית, `education` חינוך.

Visual mode / economic mode: the two result views. Visual is masonry cards with a
storefront illustration (default). Economic (תצוגה חסכונית) is a text table with no
images, for slow or strictly filtered connections (Technical Specification 2B).

Zero results: a search with no listings. The PRD treats it as a recruitment signal
(log category + city, notify opt-in). Not built yet (Story 1.8, 2.4).

Images: one free image per listing; images of people are forbidden and checked by
human review (PRD Compliance). Paid tiers (gallery, top of category) are Phase 3.

Synthetic data: every name and number in the repo is made up; fixture phones are
`+1555010xxxx` and must never be dialed (README).

FR / NFR / Story ids: FR1-FR41 and NFR-* are in `Docs/bmad/prd.md`; Epics and
Stories (for example Story 1.5 Admin Review Queue) are in `Docs/bmad/epics.md`.
Plans cite them by id.
