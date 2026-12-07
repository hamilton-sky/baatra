# Task: TP-002 - Project Scaffold & RTL Foundation

**Created:** 2026-05-26
**Size:** L

## Review Level: 2 (Plan and Code)

**Assessment:** This task establishes the application skeleton, database foundation, deployment guardrails, and RTL architecture that every later story depends on. It touches multiple cross-cutting areas but follows standard Next.js/Supabase patterns.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 1, Reversibility: 1

## Canonical Task Folder

```
Docs/taskplane-tasks/TP-002-project-scaffold-rtl-foundation/
├── PROMPT.md   ← This file (immutable above --- divider)
├── STATUS.md   ← Execution state (worker updates this)
├── .reviews/   ← Reviewer output (created by the orchestrator runtime)
└── .DONE       ← Created when complete
```

## Mission

Create the initial baatra application foundation so every later feature can build on a working, deployable baseline. The deliverable is a Next.js App Router project wired for Hebrew RTL, server-side Supabase access, an initial listings schema, and deployment-ready configuration that enforces the product's server-only integration and no-browser-secrets constraints.

## Dependencies

- **None**

## Context to Read First

> Only list docs the worker actually needs. Less is better.

**Tier 2 (area context):**
- `Docs/taskplane-tasks/CONTEXT.md`

**Tier 3 (load only if needed):**
- `Docs/bmad/epics.md` — Story 1.1 acceptance criteria
- `Docs/bmad/prd.md` — platform constraints, stack, and launch assumptions
- `Docs/Technical Specification.md` — RTL and Hebcal implementation guidance

## Environment

- **Workspace:** `C:/frg/haradi-website`
- **Services required:** Supabase project credentials for integration verification; Vercel account only if deployment smoke test is attempted

## File Scope

> The orchestrator uses this to avoid merge conflicts: tasks with overlapping
> file scope run on the same lane (serial), not in parallel. List the files and
> directories this task will create or modify. Use wildcards for directories.

- `package.json`
- `package-lock.json`
- `next.config.*`
- `tsconfig.json`
- `postcss.config.*`
- `app/*`
- `components/*`
- `lib/supabase/*`
- `lib/config/*`
- `public/*`
- `supabase/migrations/*`
- `.env.example`
- `vercel.json`
- `Docs/taskplane-tasks/BACKLOG.md`

## Steps

> **Hydration:** STATUS.md tracks outcomes, not individual code changes. Workers
> expand steps when runtime discoveries warrant it. See task-worker agent for rules.

### Step 0: Preflight

- [ ] Required files and paths exist
- [ ] Dependencies satisfied

### Step 1: Scaffold the Next.js application and RTL shell

- [ ] Create a Next.js App Router TypeScript application in the repo root with installable scripts for local development, linting, and build verification
- [ ] Implement a Hebrew-first root layout with `lang="he"`, `dir="rtl"`, and CSS/Tailwind conventions that use logical properties rather than LTR overrides
- [ ] Add a minimal homepage shell that proves SSR renders correctly and documents the foundation is not yet feature-complete
- [ ] Run targeted verification: `npm run lint`

**Artifacts:**
- `package.json` (new)
- `app/layout.tsx` (new)
- `app/page.tsx` (new)
- `app/globals.css` (new)
- `components/*` (new)

### Step 2: Add server-side Supabase integration and the initial listings schema

- [ ] Add server-only Supabase configuration helpers that keep service credentials out of browser bundles and fail clearly when required environment variables are missing
- [ ] Create the initial database migration for the `listings` table and status enum with the Story 1.1 required columns and defaults
- [ ] Add configuration or utility guardrails that make browser-to-external-service calls unnecessary for later stories
- [ ] Run targeted verification: `npm run lint`

**Artifacts:**
- `lib/supabase/*` (new)
- `lib/config/*` (new)
- `supabase/migrations/*` (new)
- `.env.example` (new)

### Step 3: Make the project deployment-ready

- [ ] Add deployment-friendly configuration for Vercel and document required environment variables and expected preview build behavior
- [ ] Verify the app can build cleanly with the new schema and server-only configuration in place
- [ ] Ensure the foundation leaves clear extension points for registration, admin review, and public search pages without forcing rewrites of the base shell
- [ ] Run targeted verification: `npm run build`

**Artifacts:**
- `vercel.json` (new or modified)
- `next.config.*` (new or modified)
- `README.md` (new if needed for setup notes)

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
- `Docs/taskplane-tasks/BACKLOG.md` — add the created Taskplane packet ID for BL-001 and note any split/foundation decisions
- `.env.example` — document required local and deployment variables

**Check If Affected:**
- `Docs/bmad/user-stories.md` — confirm no story wording needs correction after scaffold decisions
- `Docs/Technical Specification.md` — update only if implementation constraints materially differ

## Completion Criteria

- [ ] Next.js App Router app exists and builds successfully
- [ ] Hebrew RTL shell is in place and uses logical CSS conventions
- [ ] Supabase server-only helpers and initial listings migration exist
- [ ] Local lint/build verification passes
- [ ] Documentation updated

## Git Commit Convention

Commits happen at **step boundaries** (not after every checkbox). All commits
for this task MUST include the task ID for traceability:

- **Step completion:** `feat(TP-002): complete Step N — description`
- **Bug fixes:** `fix(TP-002): description`
- **Tests:** `test(TP-002): description`
- **Hydration:** `hydrate: TP-002 expand Step N checkboxes`

## Do NOT

- Expand task scope into registration, admin review, or search features
- Put Supabase service credentials in any `NEXT_PUBLIC_` variable or client bundle
- Introduce browser-direct calls to external APIs
- Rewrite product/spec documents unless implementation reality genuinely diverges
- Commit without the task ID prefix in the commit message

---

## Amendments (Added During Execution)

<!-- Workers add amendments here if issues discovered during execution.
     Format:
     ### Amendment N — YYYY-MM-DD HH:MM
     **Issue:** [what was wrong]
     **Resolution:** [what was changed] -->
