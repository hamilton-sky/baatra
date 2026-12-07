## Code Review: Step 3: Add pending listing detail view

### Verdict: REVISE

### Summary
The new admin detail route is wired into the pending queue, reuses the existing admin guard, and correctly signs the full-size review image before rendering it. `npm run lint` and `npm run build` both pass on the post-change tree, but there is still one blocking correctness gap in the detail loader: malformed route IDs currently fail as a server error instead of the intended not-found behavior for unknown/non-pending records.

### Issues Found
1. **[lib/listings/get-pending-review-detail.ts:23-33] [important]** — The detail query filters `listings.id` with the raw `listingId` route segment and throws on any Supabase error. Because `id` is a UUID column, visiting `/admin/review/not-a-uuid` will produce a PostgREST "invalid input syntax for type uuid" error and return a 500 instead of the review-safe not-found state this route is supposed to use for unknown or non-pending records. Fix: validate `listingId` as a UUID before querying (or catch/translate the invalid-UUID database error) and return `null` so `page.tsx` can continue to `notFound()`.

### Pattern Violations
- None noted beyond the blocking invalid-ID handling above.

### Test Gaps
- No coverage was added for `/admin/review/[listingId]` with a malformed ID, an unknown-but-valid UUID, or a non-pending listing ID. Those are the cases most likely to regress the 404-vs-500 behavior.

### Suggestions
- Consider making the review thumbnail clickable as well as the business-name link so the queue row feels more obviously navigable, but this is not blocking.
