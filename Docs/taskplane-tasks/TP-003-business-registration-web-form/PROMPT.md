# Task: TP-003 - Business Registration Web Form

**Created:** 2026-05-26
**Size:** M

## Review Level: 2 (Plan and Code)

**Assessment:** This task adds the first real business workflow, including server-side validation, pending listing creation, and secure image handling. It follows established app patterns but touches uploads, persistence, and user-facing error handling.
**Score:** 5/8 — Blast radius: 1, Pattern novelty: 1, Security: 2, Reversibility: 1

## Canonical Task Folder

```
Docs/taskplane-tasks/TP-003-business-registration-web-form/
├── PROMPT.md   ← This file (immutable above --- divider)
├── STATUS.md   ← Execution state (worker updates this)
├── .reviews/   ← Reviewer output (created by the orchestrator runtime)
└── .DONE       ← Created when complete
```

## Mission

Build the anonymous `/register` flow so a business owner can submit a listing without creating an account. The result should be a Hebrew RTL registration page backed by server-side validation, MIME-checked image upload, Supabase persistence, and clear success/error states that produce a pending listing for later admin review.

## Dependencies

- **Task:** TP-002 (application scaffold, Supabase helpers, and listings schema must exist)

## Context to Read First

> Only list docs the worker actually needs. Less is better.

**Tier 2 (area context):**
- `Docs/taskplane-tasks/CONTEXT.md`

**Tier 3 (load only if needed):**
- `Docs/bmad/epics.md` — Story 1.2 acceptance criteria
- `Docs/bmad/user-stories.md` — story ordering and surrounding workflow context
- `Docs/bmad/prd.md` — server-side integration and accessibility constraints

## Environment

- **Workspace:** `C:/frg/haradi-website`
- **Services required:** Supabase project or equivalent configured environment for storage/database verification

## File Scope

> The orchestrator uses this to avoid merge conflicts: tasks with overlapping
> file scope run on the same lane (serial), not in parallel. List the files and
> directories this task will create or modify. Use wildcards for directories.

- `app/register/*`
- `components/register/*`
- `lib/listings/*`
- `lib/storage/*`
- `lib/validation/*`
- `lib/supabase/*`
- `supabase/migrations/*`
- `Docs/taskplane-tasks/BACKLOG.md`

## Steps

> **Hydration:** STATUS.md tracks outcomes, not individual code changes. Workers
> expand steps when runtime discoveries warrant it. See task-worker agent for rules.

### Step 0: Preflight

- [ ] Required files and paths exist
- [ ] Dependencies satisfied

### Step 1: Build the registration page and form UX

- [ ] Create the `/register` route with a Hebrew RTL form covering the required listing fields and one optional image upload control
- [ ] Ensure mobile-first accessibility expectations are addressed in the form layout, touch targets, and base typography
- [ ] Show clear Hebrew validation and submission feedback states without requiring an account or client-side external API calls
- [ ] Run targeted verification: `npm run lint`

**Artifacts:**
- `app/register/*` (new)
- `components/register/*` (new)

### Step 2: Implement server-side validation, storage, and pending listing creation

- [ ] Add server-side validation for required fields, accepted image MIME types (`image/jpeg`, `image/png`), and the 2MB size limit
- [ ] Persist successful submissions as `pending` listings using the Supabase helpers from TP-002
- [ ] Store uploaded images through a server-side storage path and prevent invalid uploads from creating records
- [ ] Run targeted verification: `npm run lint`

**Artifacts:**
- `lib/validation/*` (new)
- `lib/listings/*` (new or modified)
- `lib/storage/*` (new)
- `lib/supabase/*` (modified if needed)

### Step 3: Finish owner-facing success and failure handling

- [ ] Return a Hebrew success confirmation that makes it clear the listing is under review
- [ ] Return meaningful Hebrew error states for invalid uploads or persistence failures without exposing internals
- [ ] Verify the route remains server-driven and does not introduce browser-direct Supabase or third-party calls
- [ ] Run targeted verification: `npm run build`

**Artifacts:**
- `app/register/*` (modified)
- `components/register/*` (modified)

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
- `Docs/taskplane-tasks/BACKLOG.md` — add the created Taskplane packet ID for BL-002 and note any follow-up items discovered during form implementation
- `.env.example` — document any new storage bucket or validation-related environment variables if introduced

**Check If Affected:**
- `Docs/bmad/user-stories.md` — confirm the story still matches the implemented field set
- `Docs/Technical Specification.md` — update only if upload/storage constraints materially differ

## Completion Criteria

- [ ] `/register` exists and renders in Hebrew RTL
- [ ] Submissions create `pending` listings server-side
- [ ] Image upload is MIME-validated server-side and limited to JPEG/PNG under 2MB
- [ ] Success and error states are clear in Hebrew
- [ ] Lint/build verification passes and documentation is updated

## Git Commit Convention

Commits happen at **step boundaries** (not after every checkbox). All commits
for this task MUST include the task ID for traceability:

- **Step completion:** `feat(TP-003): complete Step N — description`
- **Bug fixes:** `fix(TP-003): description`
- **Tests:** `test(TP-003): description`
- **Hydration:** `hydrate: TP-003 expand Step N checkboxes`

## Do NOT

- Add account creation, OTP login, or owner dashboard behavior in this task
- Bypass server-side validation for file type or size
- Upload directly from the browser to third-party APIs
- Change the listings schema beyond what the registration flow truly needs
- Commit without the task ID prefix in the commit message

---

## Amendments (Added During Execution)

<!-- Workers add amendments here if issues discovered during execution.
     Format:
     ### Amendment N — YYYY-MM-DD HH:MM
     **Issue:** [what was wrong]
     **Resolution:** [what was changed] -->

### Amendment 1 — 2026-05-27 05:05
**Issue:** The execution lane only provides `.env.example`; `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are unset, so the required live Supabase-backed registration/storage verification cannot run inside this lane.
**Resolution:** Treat live verification as an external post-lane prerequisite instead of a lane-blocking condition. In-lane completion for Step 4 requires recording the failed credential check, preserving passing static evidence (`npm run lint && npm run build` plus `tests/register-validation.test.ts`), and documenting the exact manual live checks still required once credentials exist: (1) valid submission without an image creates one `pending` listing row, (2) valid JPEG/PNG submission under 2MB creates the row and stores one private object in `listing-images`, (3) invalid MIME or oversize uploads create neither a row nor a stored object, and (4) a forced persistence failure after upload removes the uploaded object.
