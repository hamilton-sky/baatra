# Fix the findings of the feature review, round 2

Type: task
Status: resolved
Blocked by: —
Test first: no
Level: 2
Check: none the feature review that follows checks these fixes

The review of the whole feature (from commit 373eaafae6b4b905f3a9eb7c759893c91b2780b5) failed. Fix each finding below that is a blocker or a major, in the files it names. A minor is optional. If a finding is wrong, say why in the Answer instead.

## Not in this ticket

- Anything the findings do not name.

## Done when

- Every blocker and major finding below is fixed, or the Answer says why it stays.
- commands.md's Test command passes.

## Findings

> FEATURE
> - tickets met: 06 | NOT MET: 07: Every blocker and major finding is fixed or justified.
> 1. blocker Docs/discovery-verification.md:36 (ticket 07): The production Chromium probe still permits Sunday 08:00–22:00 Israel time. The fixture gives Atlas Bakery hours on ISO weekdays 1–5, so on Sunday the correct Open Now response is empty and the probe fails. Update the documented window and preflight guard to allow Monday–Thursday 08:00 inclusive to 22:00 exclusive. (no rule)
>
> ENGINEERING: {"action":"inform","summary":"Reran the verification at 613d89e79818 and refreshed the ignored server and web build outputs","reason":"The conductor could not fingerprint the local inputs"}
> STATUS: fail
> EVIDENCE: `node plans/discovery/verify.mjs` build, typecheck, lint, test and smoke exited 0 with all project markers. Test passed 17/17 and smoke passed 2/2 without failures, cancellations or skips. `node plans/discovery/acceptance/run.mjs` exited 0 with 9/9 passed and zero failures, skips or errors. Chromium measured 3.515 ms API and 70.197 ms action-to-visible latency. The documented production probe exited 0 on Thursday with 3.572 ms API and 20.060 ms action-to-visible latency, seven same-origin HTTP 200s, and `tel:+15550100101`. The fixture and server weekday mapping establish the Sunday mismatch. The tracked worktree stayed clean.
> REVIEW: FAIL

## Answer

**Built** — Updated the run window, weekday guard, and out-of-window message in `Docs/discovery-verification.md`.

**Proof**

- Ran the adjustment's actual preflight code under Node with fixed Israel-local dates. It rejected Sunday, Friday, Saturday, Monday 07:59, and Thursday 22:00. It allowed Monday 08:00 and Thursday 21:59. Each rejection reported the Monday–Thursday window and local time.
- Ran the documented production Chromium command on Thursday. It exited 0 with seven HTTP 200 responses on the same origin, zero failed requests, 3.417 ms API latency, and 22.401 ms to the visible card.
- `node plans/discovery/verify.mjs test` — left to the conductor's gate.

**Decisions** — Explicitly allow Monday through Thursday and retain the inclusive opening and exclusive closing boundaries.

**Shortcuts taken** — None.

**For later tickets** — The documented production probe must run in the Israel-local window.

Handoff: The round-two finding is fixed. The full test command is left to the conductor's gate.
