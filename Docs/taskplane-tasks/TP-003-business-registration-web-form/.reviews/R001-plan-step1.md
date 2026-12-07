## Plan Review: Step 1: Build the registration page and form UX

### Verdict: REVISE

### Summary
The Step 1 plan is close, but it currently drops one explicit UI outcome from the task prompt: the registration form must include an optional image upload control on the `/register` page. Everything else is at the right level of granularity, so this should be a small plan correction rather than a rewrite.

### Issues Found
1. **[Severity: important]** — `STATUS.md:28` only commits to creating the `/register` route and the required form fields, but `PROMPT.md:73` explicitly requires “one optional image upload control” as part of Step 1, and Story 1.2 also assumes image-bearing submissions are supported (`Docs/bmad/epics.md:250-252`). If the plan does not call out that control now, Step 1 can be marked complete without the upload UI that the later validation/storage steps depend on. Fix: update the Step 1 checkbox so it explicitly includes the optional image input alongside the required Hebrew RTL fields.

### Missing Items
- Explicitly include the optional image upload control in the Step 1 form-creation outcome.

### Suggestions
- Consider aligning the Step 1 wording more closely with `PROMPT.md:75` / `Docs/bmad/epics.md:262-264` by noting that the form should stay anonymous and server-driven, even if the deeper enforcement check remains in Step 3.
