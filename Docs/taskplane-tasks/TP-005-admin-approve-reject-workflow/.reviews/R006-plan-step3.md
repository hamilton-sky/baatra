## Plan Review: Step 3: Add non-blocking notification dispatch hooks

### Verdict: REVISE

### Summary
The Step 3 plan covers the broad shape of the requirement from `PROMPT.md`: server-side notification dispatch, failure capture, and keeping the design open for a later WhatsApp-specific task. The blocking gap is that the plan does not explicitly cover the main failure-mode outcome for this step: notification errors must not turn an otherwise successful approve/reject into an admin-facing failure, and `npm run build` alone will not prove that behavior.

### Issues Found
1. **[Severity: important]** — `STATUS.md` Step 3 currently says to add a notification boundary and capture failures, but it does not explicitly require preserving the normal admin success path when dispatch fails. In the current flow, a hook added after the DB update could still throw and replace the existing redirect/confirmation flow with an error even though the listing status already changed. Add an outcome that approve/reject still completes the normal success flow when notification dispatch fails or provider credentials are absent, and verify that path deliberately.

### Missing Items
- Add a Step 3 outcome for targeted failure-path verification: simulate a dispatcher failure (or disabled/missing provider configuration) and confirm the listing remains approved/rejected, the failure is recorded for future retry work, and the admin still gets the normal success/queue flow.

### Suggestions
- I flagged in the earlier Step 1 plan review that notification hooks should hang off the canonical server-side transition path; keep that here so only a real `pending -> approved/rejected` update emits a notification event, while `already-reviewed` / `not-found` paths stay side-effect free.
- Keep the notification boundary provider-agnostic by passing a canonical event payload from the server layer rather than coupling the UI or action forms to WhatsApp-specific details.
