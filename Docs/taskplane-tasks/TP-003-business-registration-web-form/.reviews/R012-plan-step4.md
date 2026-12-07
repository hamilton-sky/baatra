## Plan Review: Step 4: Testing & Verification

### Verdict: REVISE

### Summary
The Step 4 plan currently restates the prompt's generic gates, but it does not yet explain how the task's business-critical registration behavior will actually be verified. Because this task depends on live Supabase storage/database behavior and the repo only exposes `lint` and `build` scripts, the current plan could complete Step 4 without proving that anonymous submissions, image rejection, and pending-listing persistence work end to end.

### Issues Found
1. **[Severity: important]** — `Docs/taskplane-tasks/TP-003-business-registration-web-form/STATUS.md:62-65` is too generic for this task's verification needs. The prompt explicitly calls out a configured Supabase environment for storage/database verification (`PROMPT.md:41-45`), while `package.json:5-10` shows there is no dedicated test or integration script beyond `lint` and `build`. As written, the plan has no explicit coverage for the core acceptance paths: successful anonymous submission, successful submission with a valid image, invalid MIME/oversize rejection without record creation, and confirmation that the resulting listing is persisted as `pending`. Add a concrete verification item that covers these flows against the configured environment (automated integration if available, otherwise explicit manual/live verification).

### Missing Items
- An explicit Step 4 outcome for verifying the live registration flow against Supabase/storage, not just static checks.
- A clear decision path for `Integration tests (if applicable)`: either name the integration/manual verification that will be run, or state that no automated harness exists and manual end-to-end verification will be used instead.
- Coverage intent for the highest-risk scenarios from earlier steps: valid optional-image upload, invalid upload rejection with no listing created, and successful creation of a `pending` listing.

### Suggestions
- Record the exact commands and live-verification scenarios in STATUS as part of Step 4 so the later code review can judge the quality gate from evidence instead of inference.
- If time permits, add focused automated coverage around `validateRegistrationFormData()` and the upload-cleanup-on-persistence-failure path that earlier reviews called out, but the blocking need here is at least one explicit verification path for the real registration workflow.
