# Render visual and economic results

Type: task
Status: claimed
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
