## Plan Review: Step 1: Add admin access protection

### Verdict: REVISE

### Summary
The step captures the need for an env-backed allowlist and non-leaky `/admin/*` rejection paths, which aligns with the security intent of the task. However, the plan does not yet cover how an internal reviewer is actually authenticated so the server has an identity to compare against that allowlist. Without that outcome, Step 1 could be implemented as a route block without satisfying the story’s explicit “authenticated admin” and server-side session-verification requirement.

### Issues Found
1. **[Docs/taskplane-tasks/TP-004-admin-review-queue/STATUS.md:28] [important]** — The plan mentions server-side admin authorization from environment-backed allowlist data, but it never states how an admin becomes authenticated or how `/admin/*` obtains a server-verifiable identity/session. Story 1.5 requires that an **authenticated admin** be checked server-side against the authorized admin list (`Docs/bmad/epics.md:337-354`), and the current repo has no existing admin/session config beyond Supabase server credentials (`lib/config/env.ts:5-14`). Add an outcome that defines the minimal authentication/session mechanism for internal reviewers and ties that identity into the allowlist check.

### Missing Items
- Add a Step 1 outcome for establishing the minimal authenticated admin identity/session source that the middleware/server guard will validate against the env-backed allowlist.

### Suggestions
- Prefer a reusable `lib/auth` guard that can be called from both middleware and future server-rendered admin pages, so later steps do not rely on middleware alone for data protection.
