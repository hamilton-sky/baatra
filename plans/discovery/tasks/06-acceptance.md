# Prove discovery end to end and document local operation

Type: task
Status: open
Blocked by: 03, 05
Test first: no
Level: 1
Touches: Docs/discovery-verification.md

Execute the full bar fresh on the combined tree. Run build, typecheck, lint and test as approved in commands.md, then run the approved acceptance runner and a separate production Chromium interaction. Create Docs/discovery-verification.md (new) with the tested revision, exact commands, observed exit codes, elapsed times, named outcomes and local origin. Record any failures as observed and resolve after recording the evidence so the conductor can adjudicate the full acceptance run independently. Summarize the result and point to the verification document in Answer.

## Not in this ticket

- README and application changes belong to the preceding implementation work.

## Done when

- [Discovery verification](../../../Docs/discovery-verification.md) records exit 0, elapsed time and the matching project marker for each of build, typecheck, lint and test, with all existing tests passing and zero failures, cancellations or skips.
- The document records the acceptance runner's observed exit 0 and elapsed time, its FLOW-VERIFICATION totals and its FLOW-ACCEPTANCE results. All nine are named as passed: local-runtime, city-first, filtered-search, visual-results, economic-results, israel-hours, city-data-reload, resilient-search and local-performance. The failed list is empty and there are no skips or errors. The measured API response completion and city-selection-to-visible-result latencies are within 1000 ms and 2000 ms respectively.
- The document records a distinct interaction in a fresh, real Chromium context against the built production server. Include browser version, viewport, loopback origin, exit code and elapsed time. Verify that the city starts blank and the only initial API request is for cities, then explicitly select a city and observe a successful search and illustrated result. Report the API and visible-result latencies. Switch to the compact Economic table without a new search, retaining the city, category, keyword and enabled Open Now filter. Clear Open Now, observe one matching query and the same listing, and verify its call link by inspecting the exact tel: attribute without activating it.
- The documented observations agree with the recorded outputs. Browser requests stay on the local origin and no observed response is HTTP 400 or higher, including HTTP 500s. Any failure, skip or contradictory result is identified explicitly and leaves the affected criterion unmet.
- The approved project smoke check exits 0 and prints its project marker.

```check
$ node plans/discovery/verify.mjs smoke
exit 0
prints Verified project smoke
```

## Reference

- spec.md, map.md and commands.md

## Answer
