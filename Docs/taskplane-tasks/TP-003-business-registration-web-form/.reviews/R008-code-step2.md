## Code Review: Step 2: Implement server-side validation, storage, and pending listing creation

### Verdict: REVISE

### Summary
The prior blocking issue from R007 is addressed: `/register` is buildable again, and the post-change tree passes the configured quality check (`npm run lint`). I also spot-checked `npm run build`, which now succeeds, and the main Step 2 flow is in place: server-side validation runs before persistence, valid submissions create `pending` listings, and uploaded images are cleaned up if the later insert fails.

However, the current storage implementation still misses the task's secure-image-handling bar. Pending-upload images are placed in a public bucket and converted into public URLs immediately, which makes pre-review assets anonymously fetchable instead of remaining protected behind server/admin access.

### Issues Found
1. **[supabase/migrations/20260527042100_registration_image_bucket.sql:4] [important]** — The new `listing-images` bucket is created with `public = true`, and the upload helper then calls `getPublicUrl()` (`lib/storage/listing-images.ts:39-45`) and persists that public URL on the pending listing (`app/register/actions.ts:66`). That means images attached to still-`pending` listings become anonymously accessible before admin review, which conflicts with the task's secure image handling goal and the project's Supabase guidance to protect the image bucket with storage policies. Fix: make the bucket private, store a non-public reference (for example the object path) instead of a public URL, and serve pending images through server-mediated access or signed URLs for the admin/review flow.

### Pattern Violations
- None beyond the security issue above.

### Test Gaps
- No automated coverage exercises `validateRegistrationFormData()` for the key file cases: valid JPEG/PNG under 2MB, oversize rejection, and invalid MIME rejection.
- No automated coverage protects the upload rollback path in `submitRegistrationForm()` when storage succeeds but `createPendingListing()` fails.
- No coverage verifies that pending-listing images are not publicly exposed before approval.

### Suggestions
- Once the bucket is made private, consider returning/storing the storage object path from `uploadListingImage()` and deferring URL generation to the consumer that actually needs to render the image.
- Keep the `force-dynamic` workaround only as long as needed; the R007 build regression is fixed now, but it may still be worth revisiting whether `/register` can become safely prerenderable later.
