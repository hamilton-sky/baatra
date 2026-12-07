## Plan Review: Step 3: Make the project deployment-ready

### Verdict: REVISE

### Summary
The Step 3 plan is close, and it captures the main outcomes around deployment configuration, build verification, and leaving room for later product surfaces. However, one of the prompt's explicit deployment requirements has been generalized away, leaving the checklist loose enough that Step 3 could be marked complete without documenting the expected Vercel preview-build behavior that this server-only Supabase setup makes especially important.

### Issues Found
1. **[Severity: important]** — `STATUS.md:50` says only "Add deployment-oriented configuration and environment documentation," but `PROMPT.md:106-108` is more specific: Step 3 must add deployment-friendly configuration **for Vercel** and document both the required environment variables **and the expected preview build behavior**. That preview-build behavior is a real outcome here because the current env validation in `lib/config/env.ts` will fail hard when required server secrets are absent, so the worker needs an explicit plan item covering how preview deployments are expected to behave and be documented. Update the checkbox wording so Vercel/preview behavior is an explicit outcome rather than something implied.

### Missing Items
- Explicitly require documenting the expected Vercel preview-build behavior alongside the deployment configuration and environment-variable guidance.

### Suggestions
- Keep the Step 3 checkbox wording close to the prompt, as was done after the Step 2 revision cycle; it makes the later code review much less ambiguous.
- If setup notes end up living in `README.md`, mention there whether preview deployments are expected to build only when the server-side Supabase variables are populated or whether a fallback/non-querying path is intended.
