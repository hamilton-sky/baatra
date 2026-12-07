## Plan Review: Step 3: Add pending listing detail view

### Verdict: REVISE

### Summary
The Step 3 plan covers most of the non-obvious work for this task: it calls out an authorized detail page, translates the private storage path into a signed full-image URL, and reuses the existing admin guard. However, it still misses one workflow outcome from Story 1.5: the admin must be able to open that detail view by clicking a pending listing from the `/admin/review` queue.

### Issues Found
1. **[Docs/taskplane-tasks/TP-004-admin-review-queue/STATUS.md:52-55] [important]** — The plan adds a detail view, but it never states that queue items on `/admin/review` become navigable to that selected-record screen. Story 1.5 is explicit that “admin is authenticated and clicks a pending listing” before the detail view loads (`Docs/bmad/epics.md:344-346`), so the current checklist could be completed with an isolated detail route that is not actually wired into the review queue workflow. Fix: add an outcome for connecting each pending queue item to the detail route from the list page.

### Missing Items
- Add a Step 3 outcome for wiring `/admin/review` queue rows/cards to the pending detail view so an admin can open a selected record directly from the queue.

### Suggestions
- When shaping the detail-page data helper, keep it scoped to `pending` records and return a 404/not-found state for unknown or non-pending IDs so the review surface stays aligned with this task’s scope.
- Since Step 2 already introduced signed thumbnail URL translation, consider a shared review-data helper or shared image-signing path so the detail page does not duplicate private-path handling logic.
