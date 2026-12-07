## Code Review: Step 2: Implement server-side validation, storage, and pending listing creation

### Verdict: REVISE

### Summary
The Step 2 changes cover the intended server-side path: validation moved into a shared helper, valid submissions now create `pending` listings, optional-image submissions can persist, and uploaded files are cleaned up if the later insert fails. The configured static quality check also passes on the post-change tree (`npm run lint`).

However, the current tree introduces a blocking build regression: `npm run build` now fails while prerendering `/register` with `TypeError: Cannot read properties of undefined (reading 'businessName')`, so this step is not ready to hand off cleanly to later build-gated work.

### Issues Found
1. **[components/register/business-registration-form.tsx:46] [important]** — The current `/register` route is not buildable. On the post-change tree, `npm run build` fails with `Error occurred prerendering page "/register"` followed by `TypeError: Cannot read properties of undefined (reading 'businessName')`, which points at the form's `state.values[name]` access during prerender. This regression aligns with the concurrent removal of `export const dynamic = "force-dynamic"` from `app/register/page.tsx`: the prior tree built, but the current static-prerender path does not. Fix: either restore dynamic rendering for `/register` or make the form safely prerenderable before removing that flag, so `useActionState` always has a defined `values` object during build-time rendering.

### Pattern Violations
- None beyond the buildability regression above.

### Test Gaps
- No automated coverage exercises the new server validation helper for the key file cases: valid JPEG/PNG under 2MB, oversize image rejection, and invalid MIME rejection.
- No automated coverage protects the upload-then-insert flow, including the rollback path that deletes an uploaded object when the database insert fails.

### Suggestions
- Add a focused test around `validateRegistrationFormData()` so the MIME/size rules and required-field behavior stay stable as Step 3 refines the submission UX.
- Add an integration-style test for `submitRegistrationForm()` with mocked storage/DB helpers to lock in the no-image happy path and the upload-cleanup-on-insert-failure path.
