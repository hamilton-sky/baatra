# Add the one-line README.md at the repo root

Type: task
Status: open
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

