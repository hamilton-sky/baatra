## Code Review: Step 1: Add admin access protection

### Verdict: REVISE

### Summary
The overall approach is on the right track: the allowlist/password/session logic is reusable from both middleware and server components, and `npm run lint` passes. However, the login implementation cannot ship as written because the App Router segment defines both `page.tsx` and `route.ts` at `/admin/login`, which makes `next build` fail before the admin surface can be deployed.

### Issues Found
1. **[app/admin/login/page.tsx:1] [important]** — The `/admin/login` segment contains both `page.tsx` and `route.ts`, and Next.js rejects that during compilation. Running `npm run build` fails with: `You cannot have two parallel pages that resolve to the same path. Please check /admin/login/page and /admin/login/route.` This blocks deployment of the step. Fix by moving the POST handler to a different segment (for example `/admin/login/submit` or `/admin/session`) or by replacing the route handler with a server action used by the page.

### Pattern Violations
- None beyond the blocking App Router route-structure conflict above.

### Test Gaps
- I did not find coverage/exercise for malformed `next` values (for example public admin paths with query strings), so it would be worth checking that the eventual login target cannot loop back to `/admin/login` after the routing fix.

### Suggestions
- After relocating the POST target, tighten `resolveSafeAdminNextPath()` so it only accepts actual protected admin destinations (for example `/admin/...` excluding public login/unauthorized variants even when they include query strings).
- Quality checks exercised for this review: `npm run lint` passed. No `typecheck` or `format:check` script is configured in `package.json`.
