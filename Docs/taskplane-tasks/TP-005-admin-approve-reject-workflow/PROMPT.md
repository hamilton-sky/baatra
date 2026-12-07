# Task: TP-005 - Admin Approve & Reject Workflow

**Created:** 2026-05-26
**Size:** M

## Review Level: 2 (Plan and Code)

**Assessment:** This task changes listing state, affects public visibility, and must enforce rejection-reason validation while remaining resilient to downstream notification failures. The workflow is straightforward, but it has moderate product and security impact.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 1, Reversibility: 1

## Canonical Task Folder

```
Docs/taskplane-tasks/TP-005-admin-approve-reject-workflow/
├── PROMPT.md   ← This file (immutable above --- divider)
├── STATUS.md   ← Execution state (worker updates this)
├── .reviews/   ← Reviewer output (created by the orchestrator runtime)
└── .DONE       ← Created when complete
```

## Mission

Extend the admin review experience so internal reviewers can approve or reject pending listings safely. The delivered behavior must update listing status correctly, require a free-text rejection reason, remove processed items from the pending queue, make approved listings queryable by the public surface, and preserve the state transition even if downstream notification delivery later fails.

## Dependencies

- **Task:** TP-004 (protected admin queue and pending detail view must exist)
- **External:** Any real notification provider credentials are optional for verification, but the implementation must keep notification dispatch server-side and non-blocking

## Context to Read First

> Only list docs the worker actually needs. Less is better.

**Tier 2 (area context):**
- `Docs/taskplane-tasks/CONTEXT.md`

**Tier 3 (load only if needed):**
- `Docs/bmad/epics.md` — Story 1.6 acceptance criteria
- `Docs/bmad/user-stories.md` — surrounding review workflow and public listing expectations
- `Docs/bmad/prd.md` — reliability requirement that notifications must not block approval

## Environment

- **Workspace:** `C:/frg/haradi-website`
- **Services required:** Supabase-configured environment; notification provider credentials only if real end-to-end sends are exercised

## File Scope

> The orchestrator uses this to avoid merge conflicts: tasks with overlapping
> file scope run on the same lane (serial), not in parallel. List the files and
> directories this task will create or modify. Use wildcards for directories.

- `app/admin/*`
- `components/admin/*`
- `lib/listings/*`
- `lib/notifications/*`
- `lib/supabase/*`
- `supabase/migrations/*`
- `Docs/taskplane-tasks/BACKLOG.md`

## Steps

> **Hydration:** STATUS.md tracks outcomes, not individual code changes. Workers
> expand steps when runtime discoveries warrant it. See task-worker agent for rules.

### Step 0: Preflight

- [ ] Required files and paths exist
- [ ] Dependencies satisfied

### Step 1: Implement admin approval and rejection mutations

- [ ] Add server-side approve and reject actions for pending listings from the admin detail view
- [ ] Enforce server-side rejection-reason validation so blank rejects cannot change status
- [ ] Persist status changes, rejection reason, and any minimal audit metadata needed to support later debugging
- [ ] Run targeted verification: `npm run lint`

**Artifacts:**
- `app/admin/review/*` (modified)
- `components/admin/*` (modified)
- `lib/listings/*` (modified)
- `supabase/migrations/*` (modified if needed)

### Step 2: Make processed listings leave the queue and approved listings become public data

- [ ] Ensure approved or rejected records no longer appear in the pending queue without requiring manual refresh workarounds
- [ ] Expose approved listings through the same data layer that future public search and listing pages will query
- [ ] Keep rejected listings private while preserving their rejection reason for owner follow-up flows
- [ ] Run targeted verification: `npm run lint`

**Artifacts:**
- `app/admin/review/*` (modified)
- `lib/listings/*` (modified)

### Step 3: Add non-blocking notification dispatch hooks

- [ ] Add a server-side notification dispatch boundary or outbox hook that can send approval/rejection notifications without rolling back the status change on failure
- [ ] Log or capture notification failures in a way future retry work can build on, without exposing secrets or blocking the admin success path
- [ ] Keep the implementation compatible with a later dedicated WhatsApp notification task instead of hard-wiring browser or provider-specific behavior into the UI layer
- [ ] Run targeted verification: `npm run build`

**Artifacts:**
- `lib/notifications/*` (new)
- `lib/listings/*` (modified)
- `app/admin/review/*` (modified)

### Step 4: Testing & Verification

> ZERO test failures allowed. This step runs the FULL test suite as a quality gate.
> (Earlier steps should use targeted tests for fast feedback — see worker prompt.)

- [ ] Run FULL test suite: `npm run lint && npm run build`
- [ ] Run integration tests (if applicable)
- [ ] Fix all failures
- [ ] Build passes: `npm run build`

### Step 5: Documentation & Delivery

- [ ] "Must Update" docs modified
- [ ] "Check If Affected" docs reviewed
- [ ] Discoveries logged in STATUS.md

## Documentation Requirements

**Must Update:**
- `Docs/taskplane-tasks/BACKLOG.md` — add the created Taskplane packet ID for BL-004 and note the chosen notification-hook strategy
- `.env.example` — document any notification-related environment variables introduced, even if provider wiring remains stubbed or optional

**Check If Affected:**
- `Docs/bmad/user-stories.md` — confirm Story 1.6 still matches the workflow split between state change and notification delivery
- `Docs/Technical Specification.md` — update only if approval/rejection implementation constraints materially differ

## Completion Criteria

- [ ] Admin can approve a pending listing
- [ ] Admin cannot reject without a reason
- [ ] Processed listings leave the pending queue
- [ ] Approved listings are available to the public data layer
- [ ] Notification failures do not roll back status changes
- [ ] Lint/build verification passes and documentation is updated

## Git Commit Convention

Commits happen at **step boundaries** (not after every checkbox). All commits
for this task MUST include the task ID for traceability:

- **Step completion:** `feat(TP-005): complete Step N — description`
- **Bug fixes:** `fix(TP-005): description`
- **Tests:** `test(TP-005): description`
- **Hydration:** `hydrate: TP-005 expand Step N checkboxes`

## Do NOT

- Build the full WhatsApp provider integration in the UI layer
- Make notification success a prerequisite for approval or rejection success
- Expose rejected or pending listings through public data queries
- Add owner resubmission flow in this task
- Commit without the task ID prefix in the commit message

---

## Amendments (Added During Execution)

<!-- Workers add amendments here if issues discovered during execution.
     Format:
     ### Amendment N — YYYY-MM-DD HH:MM
     **Issue:** [what was wrong]
     **Resolution:** [what was changed] -->
