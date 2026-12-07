# Quick checks for the AI teammate. feature-flow runs these after every
# ticket, before anything is pushed. Same commands as .github/workflows/ci.yml.
Build: `npm run build`
Test: `node --experimental-strip-types --experimental-test-module-mocks --no-warnings --test tests/*.test.ts`
Lint: `npm run lint`
Smoke: `npm run lint`
