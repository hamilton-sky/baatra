## Plan Review: Step 2: Make processed listings leave the queue and approved listings become public data

### Verdict: APPROVE

### Summary
The Step 2 plan covers the core outcomes from `PROMPT.md`: processed records stop appearing in the pending queue, approved listings become available through a reusable public-facing data layer, and rejected listings remain private while preserving rejection context. Given the Step 1 redirect/revalidation work already recorded in `STATUS.md`, I do not see a blocking gap in the planned outcomes for this step.

### Issues Found
1. None.

### Missing Items
- None.

### Suggestions
- When adding the public-facing listings helper, keep its selected fields limited to data that is actually safe for public surfaces so future pages do not accidentally inherit internal-only columns such as `submitter_phone` or `rejection_reason`.
- Reuse a single canonical status filter for both the admin queue and the public helper (`pending` for queue, `approved` for public) so Step 3 can attach notification hooks without duplicating listing-state rules.
- If this step touches cache invalidation beyond the existing Step 1 redirect flow, prefer wiring it into the same server-side mutation boundary so queue removal continues to work without client-side refresh workarounds.
