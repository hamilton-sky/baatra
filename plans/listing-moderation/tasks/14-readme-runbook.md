# Write the local registration and moderation runbook

Type: task
Status: resolved
Blocked by: 11
Test first: no
Level: 1
Builder: docs
Touches: README.md

Add a section titled "Local registration and moderation" to `README.md`, written for someone starting the demo. In this order it states: what the feature does and that everything is local with synthetic data and no external call; the settings `DIRECTORY_DB_FILE` (unset means an in-memory store that is lost on exit, with a warning), `BAATRA_ADMINS` (`id:sha256hex`, with the one-line command that prints a SHA-256 for a token, `node -e "console.log(require('node:crypto').createHash('sha256').update(process.argv[1]).digest('hex'))" <token>`, and the rule that a token is at least 32 random characters and is never committed) and the existing `DIRECTORY_FILE` and `PORT`; the pages `/register`, `/admin/review` and `/listing/<id>`; that notifications are captured by a `local-capture` adapter into the `captured_notifications` table, are never sent to WhatsApp, and how a developer reads them with `node:sqlite`; and the known limits (no resubmission, no rate limit, images stored unscaled, SQLite is a release candidate module, Supabase and a live WhatsApp channel are the next dependencies). Keep the existing `Pending launch work` section and make its sentence accurate (migrations now exist locally; Supabase migrations and live channels remain).

## Not in this ticket

- Running the bar or any acceptance command (the last ticket and the conductor do that).
- Any change to code, tests, `package.json`, scripts or CI.
- Documentation inside `Docs/`.

## Done when

- `README.md` has the section described above, found by the checks below.
- The existing section `Pending launch work` is still in `README.md`, and the existing section `Local directory data` is unchanged.
- No other file changes: this is prose for the reviewer and the conductor's `Touches:` check, which already sends back any change outside `README.md` (a `git diff --name-only` command is not used because the plan cannot name the base revision a check would diff against).

```check
$ grep -c -m1 "## Local registration and moderation" README.md
exit 0
prints 1
$ grep -c -m1 "DIRECTORY_DB_FILE" README.md
exit 0
prints 1
$ grep -c -m1 "BAATRA_ADMINS" README.md
exit 0
prints 1
$ grep -c -m1 "local-capture" README.md
exit 0
prints 1
$ grep -c -m1 "/admin/review" README.md
exit 0
prints 1
$ grep -c -m1 "## Pending launch work" README.md
exit 0
prints 1
```

## Reference

- spec.md § Interfaces (settings, pages, Hebrew strings), § Risks
- `README.md` (existing sections: Local directory data, Pending launch work)
- the notification, detail page and admin page tickets this one is blocked by, for the final names

## Answer

**Built**: `README.md` gains the section "Local registration and moderation"; `Pending launch work` is kept and reworded (local SQLite migrations exist; Supabase migrations and live channels remain). `Local directory data` is unchanged.

**Proof**: the six check greps each printed 1 (Node 24.24.0). The digest command printed the SHA-256 of `abc` (`ba7816bf...15ad`) and the capture-read command printed the rows of a scratch SQLite file (removed). Only `README.md` and this ticket changed (`git status --short`).

**Decisions**: no code was changed. Settings and behaviour were taken from `main.ts`, `admin.config.ts`, `core.module.ts` and `migrations.ts`.

**Shortcuts taken**: none.

**For later tickets**: none.

Handoff: README runbook is done. Nothing further is needed from this ticket.
