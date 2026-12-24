# Tests and coverage

Measured on 24 December 2026.

| Suite | Command | Result |
| --- | --- | --- |
| Unit and API route tests (Vitest) | `npm test` | 273 passed, 26 files, about 7 s |
| End-to-end (Playwright, real Chrome) | `npm run e2e` | 54 passed, 15 files, about 3 min |
| Coverage | `npm run test:coverage` | see below; fails under 90% lines or statements |
| Row Level Security, two real users | `npm run check:rls` | 33/33 on 22 December (not re-run) |
| No secrets in the browser bundle | `npm run build && npm run check:secrets` | passed on 22 December (not re-run) |

AI calls are mocked in both suites, so they cost nothing and do not depend on Groq. Live accuracy is in [eval-summary.md](eval-summary.md).

## Coverage of the logic in lib/

| Statements | Branches | Functions | Lines |
| --- | --- | --- | --- |
| 92.8% (1990/2145) | 85.8% (1400/1632) | 94.3% (479/508) | 95.5% (1621/1697) |

`lib/operations.ts` (every edit) and `lib/store.ts` (undo and redo) have 100% line coverage.

**What is left out:** files that only run in a real browser or inside Next.js: React hooks, microphone and recorder,
CSS extraction for export, font loading, saved settings, and the cookie-based Supabase clients. The full list is in
`vitest.config.mts`. The Playwright tests use most of this code, but its coverage is not measured. Before these tests
were added, all of `lib/` including those files measured 59.4% lines.
