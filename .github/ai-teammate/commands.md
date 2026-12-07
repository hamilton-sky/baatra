# Checks for the AI teammate (github.com/hamilton-sky/ai-teammate).
# feature-flow runs Build, Lint and Smoke after every ticket and Test every few
# tickets. baatra only needs Linux, so every check is a plain command that runs
# on the teammate's own machine. To also test on Windows later, change Test to
# `teammate-run Test` and add "Test on linux:" and "Test on windows:" lines.

Runs on: linux

Build: `npm run build`
Lint: `npm run lint`
Smoke: `npm run lint`
Test: `node --experimental-strip-types --experimental-test-module-mocks --no-warnings --test tests/*.test.ts`
