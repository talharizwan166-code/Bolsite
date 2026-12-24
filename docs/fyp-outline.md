# FYP report outline: BolSite

**Working title:** BolSite: a voice-controlled website builder for English, Urdu and Roman Urdu

Points below come from this codebase; numbers come from [results/README.md](../results/README.md). Items marked **[you]**
need your own work: sources, user testing, or university details.

## Abstract

One paragraph: the problem, the approach (speech to small checked edits on a JSON site), the main result (31 of 35 commands
correct at the first attempt, median 0.8 s), and the main limit (a small test set of typed commands).

## 1. Introduction

- **Background:** small businesses rely on social media and WhatsApp; website builders assume typing, English and design skill. **[you: add sources]**
- **Idea:** describe the site aloud, watch it appear, keep changing it by talking.
- **Aim:** find out whether an AI model with a small set of checked tools can reliably edit a website from spoken English, Urdu and Roman Urdu.
- **Objectives:**
  1. Represent a website as validated JSON and draw it live.
  2. Turn commands in three language forms into typed, undoable edits.
  3. Support voice input with two speech engines.
  4. Let owners publish and receive messages, orders and bookings.
  5. Measure accuracy, speed, page quality and security.
- **Scope:** single-page business sites, 11 section types, free services only. No payments, custom domains or image upload.

## 2. Problem statement

- Existing tools need a keyboard, a mouse and mostly English. **[you: compare 3-4 builders and support this]**
- Asking AI for a whole page of HTML makes small changes slow, hard to undo and hard to check.
- Urdu adds its own problems: right-to-left layout, Nastaliq fonts, and Roman Urdu with no standard spelling (bara, bada, barha).
- **Research questions:**
  1. How accurately can an LLM turn short commands into correct edits, and does this differ by language?
  2. Is it fast enough to feel interactive?
  3. Can AI output be constrained so that a wrong answer never breaks the site?

## 3. Literature review topics

**[you: find and cite papers for each; none are listed here because none were checked]**

| Topic | Why it matters here |
| --- | --- |
| Website builders and AI site generators | The gap BolSite fills |
| Natural language to code or interface | Compare free generation with constrained edits |
| Tool calling and structured output in LLMs | The core method |
| Speech recognition for Urdu; Whisper | Choice of voice engine |
| Roman Urdu and code-switching | Why commands mix languages |
| Voice interfaces and accessibility | Push-to-talk, feedback, error recovery |
| Usability evaluation (for example SUS) | For the user study |
| Web security: Row Level Security, OWASP Top 10, prompt injection | Public forms and AI input |

## 4. Methodology

- **Process:** short iterations of about a week, each ending in a tested, committed feature:

| Weeks | Built |
| --- | --- |
| 1-2 | Site schema, renderer, AI agent with tools |
| 3-4 | Voice input, follow-ups, undo timeline, animations |
| 5-6 | Editor design, landing page, Urdu, click-to-select |
| 7 | Saving, export |
| 8 | Evaluation and documentation (done after Week 12) |
| 9-10 | Accounts, cloud projects, publishing |
| 11-12 | Inbox, email, orders, bookings, WhatsApp, stats, security review |

- **Evaluation:** a fixed set of commands with expected edits, checked automatically; plus tests, Lighthouse and a security review.
- **Use of AI in development:** state how AI coding tools were used, following your university's policy. **[you]**

## 5. System design

Source: [architecture.md](architecture.md), which has two diagrams to reuse; the README has a third.

- **Requirements:** functional (from the README features) and non-functional (speed, safety, privacy, free to run).
- **Architecture:** voice → transcription → agent → tool calls → checked patches → renderer.
- **Main decision:** JSON and tools instead of generated HTML, with the comparison table and its limits.
- **Data design:** the site schema and five tables. Draw an entity-relationship diagram from `supabase/migrations/`. **[you]**
- **Interface design:** voice panel, live preview, history timeline, right-to-left editor.
- **Security design:** Row Level Security, server-only keys, validated public endpoints.

## 6. Implementation

One section per part, with a short code extract:

| Part | Files | Point to make |
| --- | --- | --- |
| Site schema and renderer | `lib/schema.ts`, `components/renderer/` | One JSON document drives the preview, published page and export |
| Edits and undo | `lib/operations.ts`, `lib/store.ts` | 16 pure operations; all or nothing; 50 undo steps |
| Agent | `lib/agent.ts`, `lib/agent-prompt.ts`, `lib/tools.ts` | Zod check, dry run, one repair round, then reject |
| Size rules | `lib/size-rules.ts` | Plain code corrects the model where a rule is exact |
| Voice | `lib/voice/` | Two engines and handling of late speech results |
| Urdu | `components/renderer/site-words.ts`, `lib/i18n.ts` | Right-to-left layout, fonts, translated editor |
| Cloud and publishing | `lib/project-repo.ts`, `lib/server/publish.ts` | Two stores, conflict handling, published snapshot |
| Orders and bookings | `lib/order.ts`, `lib/booking.ts` | Server sets prices; slots in Pakistan time |

**Problems worth describing:**
- The model made one tool call per turn, so multi-part commands were cut short; follow-up turns fixed it.
- Browsers sometimes deliver the last words after the button is released; a 1.5 s grace period keeps them.
- A streamed page always answered 200, so missing sites needed a separate check to return a real 404.
- The security review found that public AI routes had no rate limit and that links could contain scripts; both were fixed.

## 7. Evaluation

### 7.1 Command accuracy

| Language | First attempt | Accuracy |
| --- | --- | --- |
| English | 10/11 | 90.9% |
| Roman Urdu | 17/20 | 85.0% |
| Urdu script | 4/4 | 100% |
| **All** | **31/35** | **88.6%** |

- After fixes, all 35 pass. Report this as a regression check only: the fixes were tuned on the same commands.
- On the live site, a sample of 12 gave 10/12. Both failures were multi-part commands and passed when re-run with a fresh token budget.
- Discuss all four original failures; [architecture.md](architecture.md) explains each.
- **Do not claim that Urdu script works better than English.** Four commands are too few to compare languages.

### 7.2 Speed

| Where | Median | Average | p95 |
| --- | --- | --- | --- |
| Local server, 35 commands | 831 ms | 933 ms | 2,666 ms |
| Live site, 12 commands | 1,191 ms | 1,873 ms | 7,128 ms |

### 7.3 Software quality

| Measure | Result |
| --- | --- |
| Unit tests | 273 passed |
| End-to-end tests | 54 in real Chrome |
| Coverage of the logic in `lib/` | 95.5% of lines (browser-only files excluded) |
| Row Level Security | 33/33 checks |
| Lighthouse, live landing page, mobile | 78-81 performance; 100 for the other three |
| Lighthouse, live landing page, desktop | 100 in all four |

### 7.4 User study **[you]**

Not done yet, and the biggest gap in the evaluation. A small, realistic plan:
- 8-10 people, including some who prefer Urdu.
- Five tasks: build a site, change a heading, add a menu, undo, publish.
- Record success, time, number of repeated commands, and a SUS questionnaire.
- Check your university's rules on consent and ethics first.

### 7.5 Threats to validity

- The test commands were written during the project, not collected from users.
- Commands were typed, so speech recognition errors are not included.
- Each command was run once per round, although AI output can vary.
- The first full runs are from 20 December; the prompt has grown since, and only 12 commands were run again.
- No command covers ordering, bookings or the WhatsApp button.
- There is no HTML-generating baseline, so the cost and speed comparison is an argument, not a result.

## 8. Conclusion

- **Question 1:** 88.6% at the first attempt. The failures were incomplete or over-cautious edits and one network error.
- **Question 2:** usually about a second; slower for new sites and multi-part commands.
- **Question 3:** invalid edits are rejected before they reach the site. An edit can still be valid but not what the user meant, which is why undo matters.
- **Main contribution:** a working, deployed system showing that small checked edits can support a voice website builder in three language forms.

## 9. Future work

- User study, and a larger command set collected from real users
- Measure speech recognition separately, by language and accent
- An HTML-generating baseline for a fair comparison
- A higher AI quota, and a clear message when a command is only partly done
- Custom domains ([plan](custom-domains.md)), which would also isolate published sites
- Image upload, online payments, multi-page sites
- The open items in the [security review](security-review.md)

## Appendices

| Appendix | Source |
| --- | --- |
| Test commands and expected edits | `tests/commands.md` |
| Every live result | `results/eval.csv` |
| The agent's system prompt | `lib/agent-prompt.ts` |
| Security review | `docs/security-review.md` |
| Database schema | `supabase/migrations/` |
| User guide with screenshots | **[you]** |
