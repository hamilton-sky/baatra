## Plan Review: Step 3: Add pending listing detail view

### Verdict: APPROVE

### Summary
This revised Step 3 plan now covers the full pending-review workflow the task requires: it adds the authorized detail page, signs the full-size private image, and explicitly wires `/admin/review` queue items into the detail route. It also preserves the existing admin guard and leaves room for later approval actions without over-scoping this task.

### Issues Found
1. **[Severity: minor]** — No blocking issues found in the current Step 3 plan.

### Missing Items
- None.

### Suggestions
- The R008 plan-review gap has been addressed by the new queue-to-detail navigation outcome at `STATUS.md:54`.
- When implementing the detail data loader, prefer scoping it to pending records and returning a not-found state for unknown or non-pending IDs so the route stays aligned with this task's review-only surface.
- If Step 2 already has a helper for signed review images, consider reusing that path for the full-image URL as well to avoid duplicating storage/signing behavior.
