## Plan Review: Step 4: Testing & Verification

### Verdict: REVISE

### Summary
The Step 4 plan includes the generic quality gate outcomes from `PROMPT.md` — full-suite verification, integration checks if applicable, and fixing failures before completion. However, it does not yet include any task-specific verification for the new admin review workflow, so this step could be marked complete even if `/admin/review` authorization or the queue/detail experience is still broken.

### Issues Found
1. **[Severity: important]** — `Docs/taskplane-tasks/TP-004-admin-review-queue/STATUS.md:65-69` only plans generic lint/build, existing Node tests, and optional integration tests. In this repo, `package.json:5-10` exposes only `lint` and `build`, and the lone Node test file `tests/register-validation.test.ts:1-82` exercises registration-form validation rather than the new admin review surface. As written, Step 4 can pass without verifying the task's core acceptance criteria: unauthorized `/admin/*` requests are blocked without data leakage, the pending queue renders oldest-first with the required fields/thumbnail, and the detail view loads correctly from the queue. Fix: add a Step 4 outcome for task-specific verification of those admin flows, either through targeted automated coverage or an explicit manual smoke-validation checklist if no integration harness exists yet.

### Missing Items
- Add verification that unauthenticated and non-admin requests to `/admin/*` return the intended 401/403 behavior and do not expose listing data.
- Add verification that an authorized admin sees the full pending queue oldest-first with business name, category, city, submission timestamp, and thumbnail.
- Add verification that selecting a queue item opens the detail view with all submitted fields and the full-size image, and that malformed/non-pending IDs still resolve to a safe not-found path.

### Suggestions
- Since this project currently has no `test` or `typecheck` npm script, record the exact commands used for Node-test execution and any manual admin smoke checks in the execution log when Step 4 is completed.
- If integration tests turn out to be not applicable, note why in `STATUS.md` so the completion record makes the verification scope explicit.
