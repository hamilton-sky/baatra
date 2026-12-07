## Code Review: Step 2: Build the pending queue page

### Verdict: REVISE

### Summary
The new `/admin/review` page is server-rendered, uses the existing admin guard, and the queue UI covers the required columns plus signed-image thumbnails with a reasonable empty state. `npm run lint` passes, and there were no additional configured typecheck or format-check scripts to run. I reviewed the Step 2 diff against commit `11663a88` because the full baseline hash from the request was not present in this worktree.

### Issues Found
1. **[lib/listings/get-pending-review-queue.ts:6-28] [important]** — The queue query is hard-capped at 200 rows via `DEFAULT_PENDING_REVIEW_QUEUE_LIMIT` and `.limit(limit)`, but Step 2's requirement is to show the pending review queue oldest-first. Once more than 200 listings are pending, older or newer items will disappear from `/admin/review` with no pagination, warning, or alternate access path, so reviewers cannot reliably process the full queue. Fix by removing the silent cap for now, or by adding explicit pagination/truncation UX that still preserves access to all pending records.

### Pattern Violations
- None noted in the changed application code.

### Test Gaps
- No focused automated coverage was added for `getPendingReviewQueue()` to verify oldest-first ordering, null-image fallback behavior, or signed-thumbnail mapping.
- No rendering-level coverage was added for the empty queue state versus populated queue state on `/admin/review`.

### Suggestions
- In `app/admin/review/page.tsx`, consider awaiting `requireAdminSession()` before starting `getPendingReviewQueue()` so unauthorized requests do not kick off the privileged listings query at all, even though middleware currently blocks the normal route path.
- Clean up the stray table row appended under `## Notes` in `Docs/taskplane-tasks/TP-004-admin-review-queue/STATUS.md`; it looks like an execution-log line was pasted into the notes section.
