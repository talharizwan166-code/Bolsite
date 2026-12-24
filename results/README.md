# BolSite: evaluation results

The one place for every number quoted in the README, docs, FYP report and launch material. If a number is not here, do not quote it.
Last updated 24 December 2026.

## Summary

| What | Result | When and where | Source |
| --- | --- | --- | --- |
| Command accuracy, first attempt | **31/35 (88.6%)** | 20 Dec, local server | [eval-summary.md](eval-summary.md) |
| ... English | 10/11 (90.9%) | | |
| ... Roman Urdu | 17/20 (85.0%) | | |
| ... Urdu script | 4/4 (100%) | | |
| Command accuracy, latest result after fixes | 35/35 | 20 and 24 Dec | [eval-summary.md](eval-summary.md) |
| Fixed sample of 12, on the live site | 10/12 (83.3%); the 2 failures passed when re-run with a fresh token budget | 24 Dec, production | [eval.csv](eval.csv) |
| Command latency, first attempts | median 831 ms, average 933 ms, p95 2,666 ms | 20 Dec, local server | [eval-summary.md](eval-summary.md) |
| Command latency, live site | median 1,191 ms, average 1,873 ms, p95 7,128 ms (n = 12) | 24 Dec, production | [eval-summary.md](eval-summary.md) |
| Unit tests | 273 passed in 26 files | 24 Dec | [tests.md](tests.md) |
| End-to-end tests | 54 passed in 15 files | 24 Dec | [tests.md](tests.md) |
| Coverage of the logic in `lib/` | 95.5% lines, 92.8% statements, 85.8% branches | 24 Dec | [tests.md](tests.md) |
| Size of the sample bakery site | 2.4 KB as JSON, 46 KB as exported HTML (28 KB of it CSS) | 24 Dec (JSON), 20 Dec (HTML) | `lib/sample-site.ts`, [lighthouse.md](lighthouse.md) |
| Row Level Security checks | 33/33 | 22 Dec | [security-review.md](../docs/security-review.md) |
| Lighthouse, live landing page, mobile | 78-81 performance; 100 accessibility, best practices, SEO | 24 Dec | [lighthouse.md](lighthouse.md) |
| Lighthouse, live landing page, desktop | 100 in all four | 24 Dec | [lighthouse.md](lighthouse.md) |

## How to read the accuracy numbers

- **Quote 31/35 as the accuracy.** It is the first live result of every command. 35/35 comes after the prompt and agent
  were improved using those same commands, so it shows the fixes work, not how BolSite does on commands it has not seen.
- The set is small: 35 commands, only 4 in Urdu script. One command is worth almost 3 points overall and 25 points in Urdu script.
- Commands are typed text sent to the agent. Speech recognition errors are **not** included; voice was not measured separately.
- No command covers the Week 12 features (WhatsApp button, ordering, bookings).
- The first-attempt results are from 20 December. The system prompt has grown since; the 24 December sample checks the current one.

**The two failures on the live site.** E8 ("add a menu with 4 cakes and make the whole site darker") and U4 ("add three
items") need several AI calls. Run 20 s apart they came back with only the first part done; run 75 s apart both passed.
The most likely cause is Groq's free limit of 8,000 tokens a minute: when a follow-up call is refused, the agent keeps the
edits it has. So on a busy free-tier server, a command with several parts can be applied only partly.

**Latency** is measured from sending the command to receiving the edits. Waiting between retries of the whole request is
not counted; waiting inside a multi-part command is.

## Files

| File | What it is | Rebuild with |
| --- | --- | --- |
| [eval.csv](eval.csv) | Every live command result, one row per command per run | `npm run eval:agent` (calls Groq) |
| [eval-summary.md](eval-summary.md) | Tables made from eval.csv | `npm run eval:report` (no network) |
| [tests.md](tests.md) | Test counts and coverage | `npm run test:coverage`, `npm run e2e` |
| [lighthouse.md](lighthouse.md) | Landing page, exported site, published page | see the file |
| [commands.md](commands.md), [commands-urdu.md](commands-urdu.md) | Original Week 4 and Week 6 notes; their rows are in eval.csv | history, not regenerated |

A full `npm run eval:agent` is 35 commands at about 4,100 tokens each, and the live site shares the same Groq quota. To
run part of it: `EVAL_IDS=E1,U14 npm run eval:agent` (PowerShell: `$env:EVAL_IDS="E1,U14"; npm run eval:agent`).
