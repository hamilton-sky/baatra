## Code Review: Step 3: Add non-blocking notification dispatch hooks

### Verdict: REVISE

### Summary
The step adds a clean server-side notification boundary, keeps notification failures sanitized, and preserves the canonical pending-to-reviewed transition path inside shared listing-review logic. However, the current implementation still waits on live webhook delivery during the admin action, so a slow or hanging downstream provider can block the success redirect even though the listing status has already been updated; that misses the step’s non-blocking requirement. Quality checks passed (`npm run lint`, plus `npm run build` and the targeted Node test command).

### Issues Found
1. **[lib/listings/process-listing-review.ts:36, lib/notifications/review-notifications.ts:95-108] [important]** — Notification dispatch is still on the critical path of the admin action. `processListingReview()` awaits `dispatchListingReviewNotification()`, and the underlying `fetch()` has no timeout or abort signal. If the configured webhook is slow, stalls, or hangs at the TCP/request level, the admin reviewer will sit on a blocked submit even though the DB update already committed. That violates the requirement to keep notification delivery from blocking the admin success path. Fix by making the notification step time-bounded/non-blocking — for example, wrap `fetch` with `AbortSignal.timeout(...)` or `Promise.race(...)` and convert timeout into a sanitized `failed` result, or enqueue/outbox the event before redirecting.

### Pattern Violations
- None observed beyond the blocking notification path above.

### Test Gaps
- Missing a regression test for a slow/hung notification transport timing out without preventing the approve/reject redirect.

### Suggestions
- After the blocking-path fix, add a reject-flow variant to the action tests so the notification payload path with `rejectionReason` is exercised explicitly, not only the shared approve flow.
