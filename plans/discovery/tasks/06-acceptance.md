# Prove discovery end to end and document local operation

Type: task
Status: resolved
Blocked by: 03, 05
Test first: no
Level: 1
Check: none The conductor runs the approved acceptance command after resolution.

Execute the full bar using the combined tree. In a separate Chromium context verify explicit city selection, both result modes, retained filters and call link. Record exact exit codes, named outcomes, latency and local origin in Answer. Report failures as observed and resolve after recording the evidence; the conductor adjudicates the full acceptance run independently.

## Not in this ticket

- README and application changes belong to the preceding implementation work.

## Done when

- Answer contains the actual gate and browser evidence, with any failures identified.

## Reference

- spec.md, map.md and commands.md

## Answer

- **Built** — Recorded final verification of the combined tree at `1a85e93021a495fa412d9e7237cd09a9d5266f20` in this ticket.
- **Proof, project gates** — `node plans/discovery/verify.mjs build` exited 0 in 1771 ms, `node plans/discovery/verify.mjs typecheck` exited 0 in 1340 ms, `node plans/discovery/verify.mjs lint` exited 0 in 1052 ms, and `node plans/discovery/verify.mjs test` exited 0 in 5636 ms. Each printed its matching `Verified project` marker. The full test run reported 17 passed, 0 failed, 0 cancelled and 0 skipped.
- **Proof, acceptance** — `node plans/discovery/acceptance/run.mjs` exited 0 in 8508 ms. `FLOW-VERIFICATION` reported `{"status":"passed","failure_type":null,"executed":9,"passed":9,"failed":0,"skipped":0,"errors":0}`. `FLOW-ACCEPTANCE` passed `local-runtime`, `city-first`, `filtered-search`, `visual-results`, `economic-results`, `israel-hours`, `city-data-reload`, `resilient-search` and `local-performance`, with an empty failed list. Chromium measured 2.376 ms through API response completion and 63.808 ms from city selection to visible result, within the 1000 ms and 2000 ms limits.
- **Proof, separate Chromium run** — An inline Node/Playwright probe launched the built production server with `PORT=0` and opened a fresh Chromium 153.0.8010.12 context at 320 × 800 on `http://127.0.0.1:63989`. Exit 0 in 1492.249 ms. Initially the city was blank and the only API request was `/api/cities`. Explicitly selecting בני ברק returned HTTP 200 and showed the illustrated מאפיית Atlas result. API response completion took 2.912 ms and the result appeared 34.162 ms after selection. With food, Atlas and Open Now selected, the switch to Economic retained all four controls and made zero searches. Turning off Open Now issued one matching query and the compact table displayed the same listing with `tel:+15550100101`. Verified the link attribute without activating it. Every observed request stayed on the local origin and no browser response was HTTP 400 or higher.
- **Decisions** — Used the production fixture and actual clock for the separate browser run. Checked Open Now retention while enabled, then cleared it to verify the call link independently of the listing's current hours.
- **Shortcuts taken** — none.

Handoff: The project gates, nine acceptance criteria and separate production Chromium interaction passed. The conductor can independently run the acceptance command on integration.
