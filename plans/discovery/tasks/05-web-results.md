# Render visual and economic results

Type: task
Status: submitted
Blocked by: 04
Test first: yes
Level: 2
Story: web
Builder: frontend
Touches: web/src/App.tsx, web/src/Results.tsx, web/src/styles.css, web/src/categories.tsx, web/public/storefronts/, web/test/results.test.mjs

First commit a browser test that reaches existing search summary with a controlled successful response and asserts the Economic view toggle is present. Then render real cards and the compact table from the same result objects. Add original bundled storefront illustrations, source-ordered responsive masonry as specified and Hebrew statuses with bidi-safe mixed names and times. Ensure the compact view issues no image requests for new results while active; do not prefetch card illustrations. Preserve all filters on toggle and test keyboard tab order, focus styling, table headers, 320px width, 16px base, 44px touch targets, call href and request counts. Use the web story's own browser setup. Record checkpoint proof and any setup a fresh builder needs in Answer.

## Not in this ticket

- Integrated real-server browser observations belong to the final checkpoint.

## Done when

- `node plans/discovery/verify.mjs test:web` exits 0 and prints `Verified project test:web`.

```check
$ node plans/discovery/verify.mjs test:web
exit 0
prints Verified project test:web
needs Chromium
```

## Reference

- spec.md and commands.md

## Answer

- **Built** — Added an Economic view toggle in `App.tsx`, responsive result cards and a compact table in `Results.tsx`, their styles, five original local SVG storefronts, and a Chromium test covering both modes.
- **Proof** — At `52c5a2a`, `node plans/discovery/verify.mjs test:web` reached the three-result summary, then failed on the absent Economic toggle (0 versus 1). With the implementation, the same command exited 0 with four Chromium tests passed, zero skipped and `Verified project test:web`. The result test verified staggered, unequal cards, RTL tab order, focus, valid call targets, the five scoped headers at 320px with 8px gutters, and filter preservation with no toggle-triggered search or new table images. The `typecheck` and `lint` wrappers also exited 0. Full tests and integrated observations are left to the conductor.
- **Decisions** — The mode remains independent of the search lifecycle and is selectable on empty, loading and failed searches. The visual grid measures rendered heights into sparse row spans to preserve source order, and becomes a single column at phone width. The selected-city hero compresses to give results more room. Chromium exercises the native 44px Open Now input and its label independently.
- **Shortcuts taken** — none.
- **Review fixes** — The conductor independently replayed `node plans/discovery/verify.mjs test` from an isolated copy of `52c5a2a961` with Node 24. It exited 1 with six tests passing and one `ERR_ASSERTION` at the missing Economic toggle (`0 !== 1`), with zero skips and successful browser setup. The builder reran `node plans/discovery/verify.mjs test:web` in the completed lane and observed four Chromium tests passing, zero skips and `Verified project test:web`. Typecheck and lint also passed. The replay confirms the original test-only commit demonstrates the expected product failure.
- **Round 3 review fixes and proof** — The results browser server uses a unique temporary Vite cache under the lane's `node_modules` and removes it after closing Vite. The 320px hero minimum now applies only before city selection. Phone-width table headers use 2px inline padding so קטגוריה fits on one line while the table keeps its gutters and 44px call target.
- **Round 3 test-first evidence** — At test-only commit `75591de`, `node plans/discovery/verify.mjs test:web` exited 1 with 3 passed, 0 skipped and one browser assertion failure. The selected hero measured 320px at each of 800px, 560px and 320px, and the category heading occupied two lines. After the CSS fix, the same check started with both default Vite cache paths absent, exited 0 with 4 passed and 0 skipped, and printed `Verified project test:web`.
- **Latest review fixes and proof** — The Chromium test now enters Atlas before switching modes, checks city, category, keyword and Open Now after the toggle, and counts zero toggle-triggered searches. A later Economic query renders a result whose bundled illustration was previously unseen and makes zero image requests. The single-result live region announces נמצא עסק אחד.
- **Latest test-first evidence** — At test-only commit `92a7778`, `node plans/discovery/verify.mjs test:web` exited 1 with six passed, zero skipped and an `ERR_ASSERTION` comparing the actual 1 עסקים נמצאו with the expected נמצא עסק אחד. With the App change and the same test, the command exited 0 with seven passed, zero skipped and `Verified project test:web`. The typecheck and lint wrappers also exited 0. The full Test command is left to the conductor's gate.
- **For later tickets** — Use the host Chromium and Node 24 (`/opt/homebrew/opt/node@24/bin`). The standalone acceptance run and real-server browser observations remain pending.

Handoff: The web story now renders the shared result payload as either a source-ordered illustrated grid or a request-free compact table. The final checkpoint can exercise both against the live local server.

## Review findings (round 1, test first)

inconclusive test-first proof at 52c5a2a961 (exit 1). Check the Test command, discovery and isolated dependencies. A missing runner or setup failure cannot prove a failing test.

## Review findings (round 3, checkpoint, story review of web)

FEATURE
- tickets met: 04 | NOT MET: 05: `test:web` must exit 0 and print `Verified project test:web` on a clean run.

1. blocker web/test/results.test.mjs:8 (ticket 05): Adding the results suite lets two parallel Vite processes publish into the same dependency cache. QA observed `ENOTEMPTY` on both cold full runs. Give each test server an isolated cache directory and verify the cold gate (no rule).
2. minor web/src/styles.css:207 (ticket 05): The selected hero remains 320px tall at tested widths from 320px through 800px. At phone widths the artwork disappears but the inherited minimum height leaves empty space above the filters. Override the minimum height in the selected layout (no rule).
3. minor web/src/styles.css:186 (ticket 05): At 320px the category header strands its final ה on a second line. Adjust column sizing or header padding so the label stays intact while preserving the gutters and call target (no rule).

ENGINEERING: {"action":"inform","summary":"Cold-cache race belongs to ticket 05","reason":"The second Vite browser suite introduced concurrent writes to the shared optimizer cache."}
ENGINEERING: {"action":"inform","summary":"Chromium confirmed both 320px layout issues","reason":"The selected hero measured 320px and the category header split its final glyph onto a new line."}
STATUS: fail
EVIDENCE: `node plans/discovery/verify.mjs test:web` passed 4/4 with the existing cache and left ignored build outputs. Static inspection confirmed the shared cache path. The cold-cache failure is from QA evidence and was not rerun. Chromium independently reproduced both layout issues against the built assets.
REVIEW: FAIL
