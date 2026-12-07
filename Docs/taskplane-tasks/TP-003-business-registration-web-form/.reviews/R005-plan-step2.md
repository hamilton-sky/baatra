## Plan Review: Step 2: Implement server-side validation, storage, and pending listing creation

### Verdict: REVISE

### Summary
The Step 2 plan covers the main validation, storage, and persistence goals at a good outcome level, but it currently misses one schema-alignment outcome that is necessary for the step to succeed on the current tree. As written, the worker could complete these checkboxes yet still leave valid no-image submissions unable to persist, because the form makes the image optional while the existing `listings` table still requires a non-null `image_url`.

### Issues Found
1. **[Severity: important]** — `STATUS.md:39-41` does not explicitly require handling successful submissions when no image is attached, even though the product flow makes the image optional (`PROMPT.md:73`, `components/register/business-registration-form.tsx:126-130`) and the current schema still defines `image_url text not null` plus `submitter_phone text not null` (`supabase/migrations/20260526164000_initial_listings.sql:25-38`). Without calling out that persistence/schema alignment outcome, Step 2 can be marked complete while valid anonymous submissions without an image still fail at insert time or rely on an ad hoc schema change. Fix: add a Step 2 checkbox that explicitly commits to making optional-image submissions persist correctly against the current schema — e.g. by introducing a justified migration/default/nullability strategy for `image_url` and by defining how DB-required fields such as `submitter_phone` are populated during insert.

### Missing Items
- Explicit schema/persistence compatibility for the optional-image path, so a valid submission without an upload still creates a `pending` listing successfully.

### Suggestions
- If the storage upload happens before the DB insert, consider planning for cleanup of orphaned objects when persistence fails after upload; this is a nice safety improvement but not a blocker for Step 2 approval.
