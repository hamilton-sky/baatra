# Fix the findings of the feature review, round 1

Type: task
Status: open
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
> - tickets met: 06
>
> 1. major Docs/discovery-verification.md:40 (ticket 06): The production Chromium command requires Atlas Bakery to be open at the real Israel-local time. It passes during business hours and rejects a correct empty Open Now result after closing or on weekends. Use an isolated synthetic fixture with a verified open interval for the probe, keeping the production launcher and real clock, or document the required Israel opening window and check it before running the assertions. (no rule)
>
> ENGINEERING: {"action":"inform","summary":"Reran verification at 356813e3f2e7 and refreshed the ignored server and web build outputs","reason":"The conductor could not fingerprint the local verification inputs"}
>
> STATUS: fail
> EVIDENCE: `node plans/discovery/verify.mjs` build, typecheck, lint, test and smoke each exited 0 with its project marker. Test passed 17/17 and smoke passed 2/2 with zero failures, cancellations or skips. `node plans/discovery/acceptance/run.mjs` exited 0 with 9/9 passed, zero failures, skips or errors, and 4.29 ms API and 63.85 ms visible-result latency. The documented Chromium command exited 0 during open hours with 3.50 ms API and 17.67 ms visible-result latency, seven same-origin HTTP 200 responses and `tel:+15550100101`. The tracked worktree stayed clean.
> REVIEW: FAIL

## Answer
