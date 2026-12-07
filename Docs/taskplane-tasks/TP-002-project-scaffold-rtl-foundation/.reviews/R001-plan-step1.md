## Plan Review: Step 1: Scaffold the Next.js application and RTL shell

### Verdict: REVISE

### Summary
The Step 1 plan is close, but it drops two explicit outcomes from the task prompt that are central to this foundation story. As written, the worker could complete the checklist without actually establishing the Tailwind RTL foundation or making the placeholder homepage clearly communicate that the product is not feature-complete yet.

### Issues Found
1. **[Severity: important]** — The Step 1 checklist in `STATUS.md` collapses the prompt's "CSS/Tailwind conventions" requirement into generic "logical CSS conventions" only. Story 1.1 explicitly calls for Tailwind CSS configured RTL-native (`Docs/bmad/epics.md:210-222`), and the prompt requires "CSS/Tailwind conventions that use logical properties rather than LTR overrides" (`PROMPT.md:79-81`). Add an outcome that explicitly covers Tailwind setup/configuration for RTL-native usage so this foundation work cannot be skipped accidentally.
2. **[Severity: important]** — The homepage item no longer includes the prompt's requirement that the shell "documents the foundation is not yet feature-complete" (`PROMPT.md:81`). A generic SSR homepage shell (`STATUS.md:30`) could satisfy the current wording while omitting the intended placeholder/under-construction messaging. Add that expectation back into the checklist so the deliverable matches the step definition.

### Missing Items
- Explicit Tailwind CSS/RTL-native setup as part of the scaffold outcome, not just generic CSS conventions.
- Explicit placeholder messaging on the homepage that tells reviewers/users this is only the foundation shell and not the finished product.

### Suggestions
- Consider tightening the first checkbox to mention the expected script surface explicitly (`dev`, `lint`, and `build`) so later steps can rely on those commands without ambiguity.
- If the worker plans to satisfy the "component-level RTL" expectation via shared shell/components rather than only the root `<html>` element, note that in STATUS to make the intent clearer for the later code review.
