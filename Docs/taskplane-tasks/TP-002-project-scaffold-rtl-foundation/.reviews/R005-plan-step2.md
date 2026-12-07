## Plan Review: Step 2: Add server-side Supabase integration and the initial listings schema

### Verdict: REVISE

### Summary
The Step 2 plan is close and it captures the main foundation outcomes: server-only Supabase helpers, the initial listings migration, and architectural guardrails that keep browser-to-external-service calls out of scope. However, it drops one explicit requirement from the task prompt and Story 1.1: the migration must include the required defaults, not just the required columns, so the current checklist is still loose enough to miss a contract the later stories depend on.

### Issues Found
1. **[Severity: important]** — `STATUS.md:41` says only "Create the initial `listings` schema migration with the required status enum and columns," but the step definition in `PROMPT.md:94` and Story 1.1 acceptance criteria in `Docs/bmad/epics.md:232-234` require the migration to include the Story 1.1 required **columns and defaults**. That omission matters because the foundation schema needs to lock in defaults such as `erev_shabbat_offset_minutes` defaulting to `60`; otherwise the step could be marked complete while still missing a required behavior. Update the checkbox wording so defaults are an explicit outcome of the migration work.

### Missing Items
- Explicitly require the initial migration to include the Story 1.1 default values, not only the enum and column set.

### Suggestions
- Consider mentioning `.env.example` alongside the Supabase helper/env-validation work, since Step 2 lists it as an artifact in `PROMPT.md:98-102` and this is the moment when the required server-side variables become concrete.
- As with the Step 1 review cycle, keep the checklist language close to the prompt wording when a requirement is easy to accidentally skip; it makes the later code review much less ambiguous.
