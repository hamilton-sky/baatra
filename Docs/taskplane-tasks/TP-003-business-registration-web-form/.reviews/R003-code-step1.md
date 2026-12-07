## Code Review: Step 1: Build the registration page and form UX

### Verdict: REVISE

### Summary
The new `/register` route generally meets the Step 1 UX goals: the page is Hebrew/RTL, the form is mobile-friendly, and the server-driven feedback flow is in place. `npm run lint` passes, and I also spot-checked `npm run build`, which passes on the current tree. However, the form currently omits the multipart encoding required for the optional file field, so the image upload control will not participate in browser-native/server-driven submissions.

### Issues Found
1. **[components/register/business-registration-form.tsx:187] [important]** — The form includes an `<input type="file" name="image">` but does not set `encType="multipart/form-data"`. In the browser-native submission path that server actions are meant to preserve, the selected image will not be transmitted without multipart encoding, so the new optional upload control is effectively non-functional unless JS interception happens to mask it. Fix: add `encType="multipart/form-data"` to the `<form>` now so the anonymous server-driven flow works correctly before Step 2 wires in MIME/size validation and persistence.

### Pattern Violations
- None identified beyond the blocking issue above.

### Test Gaps
- No scenario currently verifies that the registration form submits as multipart when an image is selected, which would have caught the missing `encType`.
- There is still no automated coverage around the server-action validation states for required fields; adding a focused integration/render test later would reduce regressions as Step 2 and Step 3 expand the flow.

### Suggestions
- Consider removing `force-dynamic` from `app/register/page.tsx` unless a later step truly needs per-request rendering; the current page has no request-specific data.
- When Step 2 lands, update the temporary success copy in `submitRegistrationForm` so it reflects the real persistence/upload behavior instead of the current placeholder message.
