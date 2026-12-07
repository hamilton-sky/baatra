## Code Review: Step 3: Add pending listing detail view

### Verdict: APPROVE

### Summary
This revision closes the R010 gap: malformed detail-route IDs now short-circuit to `null` in `getPendingReviewDetail()` and the page correctly converts missing or non-pending records into `notFound()`. The queue is wired into the new detail route, the existing admin guard is reused on the page, and both `npm run lint` and `npm run build` pass on the post-change tree.

### Issues Found
1. **[N/A] [minor]** — No blocking issues found in the current Step 3 implementation.

### Pattern Violations
- None noted.

### Test Gaps
- There is still no automated coverage for `/admin/review/[listingId]` with malformed IDs, unknown-but-valid UUIDs, non-pending listing IDs, or records without an image. The runtime behavior looks correct from code inspection, but these would be the highest-value regression tests when this area gains test coverage.

### Suggestions
- Consider making the queue thumbnail link to the same detail route as the business name so the row has a stronger visual affordance for opening the full review screen.
