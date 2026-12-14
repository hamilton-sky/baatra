# Map: token-check

## Destination

README.md exists at the repo root with one line, `# ai-teammate`, and nothing else in the repo changes.

**The bar.** `git diff main --stat` shows only README.md changed, with 1 insertion.

## How to work this

- See what is ready: `python3 scripts/flow-status.py token-check`. Take the lowest numbered READY ticket.
- Commands live in `commands.md` (frozen). Lessons live in `learnings.md` (append only).
- Status lives only in the ticket files.

## Decisions so far

- Plan — the repo is docs only (no build, test or lint tooling), so the commands are git based checks.

## Open questions

- The brief does not say what the line should say; `# ai-teammate` is assumed (spec.md Decisions).
- 01 — README.md created with the single line '# ai-teammate'.
