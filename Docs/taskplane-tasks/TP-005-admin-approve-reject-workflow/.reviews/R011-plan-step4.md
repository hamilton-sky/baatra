## Plan Review: Step 4: Testing & Verification

### Verdict: REVISE

### Summary
The Step 4 plan currently repeats the prompt’s generic quality gates, but it still does not say how TP-005’s actual approve/reject workflow will be verified in this repo. Because `package.json` only exposes `lint` and `build`, the current checklist could be completed without running the existing Node-based admin-review coverage or explicitly smoke-checking the rejection path and non-blocking notification behavior.

### Issues Found
1. **[Severity: important]** — `Docs/taskplane-tasks/TP-005-admin-approve-reject-workflow/STATUS.md:62-65` is too generic for this task’s verification needs. In this repo, `package.json:5-10` has no `test` script, while the existing direct Node suites already cover the task’s core risk areas: admin auth gating in `tests/admin-auth.test.ts:36-109`, queue/detail/public-listing data behavior in `tests/admin-review-data.test.ts:10-257`, and notification-failure redirect handling in `tests/admin-review-actions.test.ts:11-243`. As written, Step 4 can still be marked complete after `lint`/`build` alone, without proving the acceptance criteria from `PROMPT.md:23` and `PROMPT.md:135-140`. **Fix:** add a Step 4 outcome that explicitly runs the relevant Node test command(s), or names an equivalent manual verification path if no single integration harness exists.
2. **[Severity: important]** — `STATUS.md:63` leaves “Integration tests (if applicable)” undefined even though the highest-risk remaining behavior is rejection-specific: blank rejects must be blocked and failed notifications must not undo a real rejection. Earlier Step 3 review feedback already called out the missing reject-flow regression coverage, and the current action tests are still approve-heavy (`tests/admin-review-actions.test.ts:11-143` only exercises approve redirects, while the later rejection payload case validates sanitization rather than the reject action path). **Fix:** add an explicit Step 4 verification outcome for the reject flow — either automated reject-action coverage or a manual/admin smoke test that proves rejection validation and non-blocking failure handling end to end.

### Missing Items
- An explicit Step 4 item naming the actual Node test command(s) that constitute the repo’s full non-UI test suite for this task.
- A concrete verification path for rejection behavior: blank reason rejected, valid rejection removes the listing from the queue, and notification failure does not roll back the status change.
- A clear resolution for “if applicable” integration coverage: either identify the integration/manual workflow that will be run, or state that no separate harness exists and document the fallback verification scope.

### Suggestions
- When Step 4 is completed, record the exact verification commands and any manual smoke scenarios in the execution log so the later code review can judge the quality gate from evidence rather than inference.
- If there is no dedicated integration harness, say that explicitly in `STATUS.md` instead of leaving the checkbox wording ambiguous.
