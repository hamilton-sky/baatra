# Add the one-line README.md at the repo root

Type: task
Status: resolved
Blocked by: —
Test first: no
Level: 1
Builder: docs
Touches: README.md

The repo has no README.md. Create `README.md` at the repo root containing exactly one line, `# ai-teammate`, ending in a newline. Change nothing else. Then run the bar from the map and record its output in the Answer.

## Not in this ticket

- Any other file, or any further README content (badges, setup, description). Not planned.

## Done when

- `README.md` exists at the repo root and has exactly 1 line: `grep -c '' README.md` prints `1`.
- Its content is `# ai-teammate`.
- `git diff main --stat` (once committed) lists only README.md with 1 insertion; record this in the Answer.

```check
$ grep -c '' README.md
prints 1
$ grep -x '# ai-teammate' README.md
prints # ai-teammate
```

## Reference

- spec.md § Design

## Answer


- **Built**: `README.md` (one line, `# ai-teammate`).
- **Proof**: `grep -c '' README.md` printed `1`. `grep -x '# ai-teammate' README.md` printed `# ai-teammate`. `git diff --check` exited 0. `git diff main --stat -- README.md` printed `README.md | 1 +` and `1 file changed, 1 insertion(+)`. The unfiltered `git diff main --stat` also lists the plan files under plans/token-check/, because the plan commit 90c00f1 is on this branch and not on main. README.md is the only non-plan file, with 1 insertion.
- **Decisions**: used the line from spec.md Decisions.
- **Shortcuts taken**: none.
- **For later tickets**: none.
