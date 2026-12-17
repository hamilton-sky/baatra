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
- **For later tickets** — Use the host Chromium and Node 24 (`/opt/homebrew/opt/node@24/bin`). The standalone acceptance run and real-server browser observations remain pending.

Handoff: The web story now renders the shared result payload as either a source-ordered illustrated grid or a request-free compact table. The final checkpoint can exercise both against the live local server.

## Review findings (round 1, test first)

inconclusive test-first proof at 52c5a2a961 (exit 1). Check the Test command, discovery and isolated dependencies. A missing runner or setup failure cannot prove a failing test.
