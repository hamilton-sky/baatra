# Task: TP-004 - Admin Review Queue

**Created:** 2026-05-26
**Size:** M

## Review Level: 2 (Plan and Code)

**Assessment:** This task introduces a privileged admin surface, queue retrieval, and pending listing detail access. It uses common web-app patterns but raises security requirements because `/admin/*` data must stay private.
**Score:** 5/8 — Blast radius: 1, Pattern novelty: 1, Security: 2, Reversibility: 1

## Canonical Task Folder

```
Docs/taskplane-tasks/TP-004-admin-review-queue/
├── PROMPT.md   ← This file (immutable above --- divider)
├── STATUS.md   ← Execution state (worker updates this)
├── .reviews/   ← Reviewer output (created by the orchestrator runtime)
└── .DONE       ← Created when complete
```

## Mission

Create the first internal admin workflow for reviewing pending listings. The deliverable is a protected `/admin/review` experience that only authorized internal reviewers can access, shows pending listings oldest-first with thumbnails, and provides a detail view with all submitted fields plus the full image needed for approval decisions.

## Dependencies

- **Task:** TP-002 (application foundation and persistence helpers must exist)
- **Task:** TP-003 (pending listing submissions must exist for the queue to review)

## Context to Read First

> Only list docs the worker actually needs. Less is better.

**Tier 2 (area context):**
- `Docs/taskplane-tasks/CONTEXT.md`

**Tier 3 (load only if needed):**
- `Docs/bmad/epics.md` — Story 1.5 acceptance criteria
- `Docs/bmad/user-stories.md` — adjacent review workflow context
- `Docs/bmad/prd.md` — admin security and performance constraints

## Environment

- **Workspace:** `C:/frg/haradi-website`
- **Services required:** Supabase-configured environment; admin allowlist values available in server-side environment variables for access checks

## File Scope

> The orchestrator uses this to avoid merge conflicts: tasks with overlapping
> file scope run on the same lane (serial), not in parallel. List the files and
> directories this task will create or modify. Use wildcards for directories.

- `app/admin/*`
- `components/admin/*`
- `lib/auth/*`
- `lib/listings/*`
- `lib/supabase/*`
- `middleware.ts`
- `Docs/taskplane-tasks/BACKLOG.md`

## Steps

> **Hydration:** STATUS.md tracks outcomes, not individual code changes. Workers
> expand steps when runtime discoveries warrant it. See task-worker agent for rules.

### Step 0: Preflight

- [ ] Required files and paths exist
- [ ] Dependencies satisfied

### Step 1: Add admin access protection

- [ ] Implement server-side admin authorization using an allowlist sourced from server environment variables
- [ ] Protect `/admin/*` so unauthenticated or unauthorized requests receive a 401/403 path that does not leak listing data
- [ ] Keep the admin access approach simple and internal-team friendly while leaving room for later hardening
- [ ] Run targeted verification: `npm run lint`

**Artifacts:**
- `lib/auth/*` (new)
- `middleware.ts` (new or modified)
- `app/admin/*` (new)

### Step 2: Build the pending queue page

- [ ] Create `/admin/review` with a server-rendered queue of `pending` listings sorted by `created_at` ascending
- [ ] Display the required queue columns: business name, category, city, submission timestamp, and image thumbnail
- [ ] Keep the page efficient enough to remain reasonable for the expected queue size without premature optimization
- [ ] Run targeted verification: `npm run lint`

**Artifacts:**
- `app/admin/review/*` (new)
- `components/admin/*` (new)
- `lib/listings/*` (modified)

### Step 3: Add pending listing detail view

- [ ] Add an admin detail view that shows all submitted listing fields and the full submitted image for a selected pending record
- [ ] Reuse the same authorization guard so the detail view never exposes data to unauthorized users
- [ ] Leave clear hooks for later approve/reject actions without implementing them in this task
- [ ] Run targeted verification: `npm run build`

**Artifacts:**
- `app/admin/review/*` (modified)
- `components/admin/*` (modified)
- `lib/listings/*` (modified)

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
- `Docs/taskplane-tasks/BACKLOG.md` — add the created Taskplane packet ID for BL-003 and note the chosen admin access strategy
- `.env.example` — document any admin allowlist environment variables introduced for authorization

**Check If Affected:**
- `Docs/bmad/user-stories.md` — confirm Story 1.5 still matches the admin queue shape
- `Docs/Technical Specification.md` — update only if the implementation requires materially different admin review assumptions

## Completion Criteria

- [ ] `/admin/review` is protected from unauthorized access
- [ ] Pending listings render oldest-first with the required summary fields and thumbnail
- [ ] Admin can open a detail view with the full submission and image
- [ ] Lint/build verification passes
- [ ] Documentation updated

## Git Commit Convention

Commits happen at **step boundaries** (not after every checkbox). All commits
for this task MUST include the task ID for traceability:

- **Step completion:** `feat(TP-004): complete Step N — description`
- **Bug fixes:** `fix(TP-004): description`
- **Tests:** `test(TP-004): description`
- **Hydration:** `hydrate: TP-004 expand Step N checkboxes`

## Do NOT

- Add approve/reject mutations in this task
- Expose admin listing data through redirects, client-side-only guards, or public APIs
- Introduce business owner auth or self-serve dashboard behavior here
- Over-engineer auth beyond what the internal review flow currently needs
- Commit without the task ID prefix in the commit message

---

## Amendments (Added During Execution)

<!-- Workers add amendments here if issues discovered during execution.
     Format:
     ### Amendment N — YYYY-MM-DD HH:MM
     **Issue:** [what was wrong]
     **Resolution:** [what was changed] -->
