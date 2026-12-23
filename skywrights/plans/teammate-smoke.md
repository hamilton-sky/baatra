# Plan: teammate-smoke

A smoke test of AI Teammate, asked for as a one-line change.

## Goal

Someone who reads `README.md` learns that the admin page for searches without results is at `/admin/zero-results`.

## Done when

- `grep -cF -- '- `/admin/zero-results`:' README.md` prints `1`: the line is there, and only once.
- `git diff --stat main -- README.md` on the build branch shows 1 insertion and 0 deletions.
- The line is true: after `npm start`, signing in at `/admin/zero-results` shows the searches without results, not the review queue.
- Wrong input: opening `/admin/zero-results` without a token shows only the sign-in form and no search data.
- What exists still works: `npm test` passes, with no test changed.

## Files

- `README.md`: one line in the "Pages" list, after `/admin/review`: "- `/admin/zero-results`: the admin page for searches without results."

## Before building

**The page isn't on `main` yet.** There, `/admin/zero-results` still shows the review queue, so the line would be wrong today. Two unmerged branches build the page: `ai/zero-results-teammate` and `claude/zero-results`. **Both already add their own README line for it.**

- Assumption: build this only after one of them is merged.
- Assumption: if the merged branch brought its line along, this plan has nothing left to build. Close it without a second line.

## Not included

- The page itself, its data, and any explanation of the counts.
- Any other change to `README.md`.

## The way chosen

One line in the "Pages" list, where the README already names every other page.

**Rejected: adding the line now, marked as "planned".** It would need a second edit once the page is merged, and would conflict with the README changes on both branches.
