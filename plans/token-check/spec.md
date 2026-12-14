# token-check — Spec

## Problem

The repository has no README.md at its root. The brief asks for a one-line README addition.

## Goal and the bar

README.md exists at the repo root with exactly one line. Bar: `git diff main --stat` lists only README.md, with 1 insertion.

## Scope

In: README.md at the repo root, one added line.
Not in scope: any other file or content change.

## Design

Create README.md containing the single line `# ai-teammate`.

### Decisions

- **Line text** — options: A) `# ai-teammate` (the repo name as a title), B) a description sentence. Chosen: A. Why: the brief gives no text, A needs no invented claims about the project. Rejected: B.

## Interfaces

None. The only artifact is the file README.md.
