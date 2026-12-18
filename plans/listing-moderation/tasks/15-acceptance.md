# Run the bar and leave the handoff notes

Type: task
Status: open
Blocked by: 13, 14, 16
Test first: no
Level: 1

This is the acceptance ticket. It changes no file. It runs the checkable parts of the bar from the repo top (the discovery acceptance, `Test`, `Lint`, `Typecheck` and `Smoke`), writes what each printed and anything that failed in the Answer as handoff notes, and resolves even if a command fails. It does not run the plan's own acceptance command (`node plans/listing-moderation/acceptance/run.mjs`): the conductor runs that once every ticket is resolved. Which requirements that command proves when green, and which are only mapped or deferred, is the Traceability table in `spec.md`.

## Not in this ticket

- The plan's acceptance suite and its runner (a tester writes them before the build; the conductor runs them).
- Fixes for any failure found here; they go back as new tickets.
- Any change to product code, tests, the README, `package.json`, scripts or CI.

## Done when

- The existing discovery acceptance, `Test`, `Lint`, `Typecheck` and `Smoke` are run and what each printed is recorded in the Answer. A failure is recorded there and does not stop this ticket from resolving; the check block below reports it for the reviewer, and the conductor's own acceptance run is the gate.

```check
$ node plans/discovery/acceptance/run.mjs
exit 0
prints "failed":[]
$ node plans/discovery/verify.mjs test
exit 0
prints Verified project test
$ node plans/discovery/verify.mjs lint
exit 0
prints Verified project lint
$ node plans/discovery/verify.mjs typecheck
exit 0
prints Verified project typecheck
$ node plans/discovery/verify.mjs smoke
exit 0
prints Verified project smoke
```

## Reference

- spec.md § Goal and the bar, § Traceability
- `plans/discovery/commands.md`

## Answer
