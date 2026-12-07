## Plan Review: Step 1: Implement admin approval and rejection mutations

### Verdict: REVISE

### Summary
The Step 1 plan captures the core approve/reject outcomes, but it misses two workflow-safety items that are easy to overlook in this codebase. Because the current detail page only loads `pending` records, the implementation needs an explicit plan for stale/concurrent submissions and for where the admin lands after a successful decision; otherwise the step can ship a brittle review flow.

### Issues Found
1. **[Severity: important]** — `STATUS.md:28-30` does not explicitly require the mutations to be conditional on the listing still being `pending`. That is a real safety gap for a review workflow: a stale tab, double-submit, or two admins acting at nearly the same time could otherwise overwrite an already-processed record. Add an outcome stating that approve/reject transitions must only succeed from `pending` and must return a clear handled result when the row was already reviewed.
2. **[Severity: important]** — The plan does not cover the post-action navigation/state from the pending-only detail page. Right now `/admin/review/[listingId]` calls `getPendingReviewDetail()` and `notFound()`s when the row is no longer `pending` (`app/admin/review/[listingId]/page.tsx:26-30`, `lib/listings/get-pending-review-detail.ts:35-37`). After a successful approve/reject, the worker needs an explicit outcome to redirect/revalidate back to the queue or otherwise show a success state, instead of leaving the admin on a page that immediately disappears.

### Missing Items
- Add an outcome for stale/concurrent action handling: only mutate rows whose current status is `pending`, and surface a friendly "already processed" result if not.
- Add an outcome for the admin success path after approve/reject from the detail page (redirect/revalidate to the queue or equivalent confirmed state).

### Suggestions
- Keep the rejection validation response explicitly Hebrew-facing, since Story 1.6 calls for a Hebrew validation message on blank rejection.
- Consider centralizing the status-transition logic in a single server-side helper so Step 3 can attach notification hooks without duplicating approve/reject rules.
