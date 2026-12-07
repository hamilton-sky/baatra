## Code Review: Step 1: Scaffold the Next.js application and RTL shell

### Verdict: REVISE

### Summary
The scaffold is close: the Next.js/Tailwind/RTL foundation is in place, `lang="he"` and `dir="rtl"` are correctly applied at the root, and the configured quality check (`npm run lint`) passes. However, the homepage does **not** currently prove SSR at request time as claimed: `npm run build` reports `○ /` as a static prerendered route, so the timestamp shown on the page is generated at build time rather than per request.

### Issues Found
1. **[app/page.tsx:3] [important]** — The home route is statically optimized, not request-time SSR. `HomePage()` formats `new Date()` on the server, but because the route has no dynamic signal, `next build` emits `○ /` (static) and bakes that timestamp into the build output. This misses the step requirement to “prove SSR renders correctly” and makes the UI copy in `components/home-shell.tsx:50-55` inaccurate. Fix by forcing dynamic rendering for this route (for example `export const dynamic = "force-dynamic";` or an equivalent no-store/dynamic signal), or change the requirement/copy if a static shell is actually intended.

### Pattern Violations
- None noted beyond the static/dynamic mismatch above.

### Test Gaps
- There is no verification that the homepage remains dynamically server-rendered; this regressed silently until `npm run build` showed the route as static. Add a lightweight check or documented expectation for the route mode so future scaffold edits do not reintroduce static prerendering.

### Suggestions
- No `typecheck` or `format:check` command is configured in project config or `package.json`, so only `npm run lint` was available for the required quality-check pass.
- `npm run build` also completed successfully aside from the behavioral SSR mismatch described above.
