## Plan Review: Step 3: Add non-blocking notification dispatch hooks

### Verdict: REVISE

### Summary
The revised Step 3 plan fixes the main gap from R006 by explicitly covering the admin-facing success path when notification dispatch is disabled or fails after the status change. The remaining blocking issue is that `STATUS.md` no longer carries forward the prompt's requirement that failure capture be safe and sanitized; for a provider-facing notification hook, that is an important outcome-level risk to state explicitly.

### Issues Found
1. **[Severity: important]** — `STATUS.md` Step 3 now says to "Capture notification failures without rolling back the status change" (`STATUS.md:51`), but it dropped the prompt's paired requirement to do that **without exposing secrets** (`PROMPT.md:98`). That omission matters because this step introduces server-side integration/logging boundaries where a naive implementation could dump raw provider errors, request payloads, auth headers, or full phone/message contents into logs. Add an explicit outcome that failure capture is sanitized/structured for future retry work (for example: event type, listing ID, decision, timestamp, redacted error code/message) and does not log credentials or sensitive payload contents.

### Missing Items
- Add a Step 3 outcome that notification failure logging/capture must be secret-safe and privacy-conscious, not just non-blocking.

### Suggestions
- Keep the notification event payload canonical and provider-agnostic so the later WhatsApp task can plug into the same boundary without changing admin UI code.
- Attach dispatch only to the real `pending -> approved/rejected` transition path so `already-reviewed` / `not-found` outcomes remain side-effect free.
