# BolSite

**Speak, and your website appears.** BolSite is a website builder you control by voice, in English, Urdu or Roman Urdu.
Say "make a website for my bakery with a pink theme" and it builds live in front of you. Keep talking to change it,
publish it with one click, and receive orders, bookings and messages from your customers.

**Live:** https://bolsite.vercel.app (no account needed to try the editor)

> **Demo GIF goes here.** Record it with [docs/launch/demo-script.md](docs/launch/demo-script.md), save it as `docs/demo.gif`,
> and replace this note with `![BolSite demo](docs/demo.gif)`.

## Features

**Build by voice**
- English, Urdu script and Roman Urdu, including mixed sentences ("heading ko bara karo")
- Two voice engines: the browser's own speech recognition (instant) and Groq Whisper (runs in other browsers too)
- Hold the mic button or Space to talk, or type the command
- Follow-ups such as "make it bigger", and a question with clickable answers when a command is unclear
- Click any text and say what to change, or double-click to edit it by hand
- Undo and redo for everything, with a timeline you can jump back in
- Urdu websites laid out right to left with Urdu fonts; the editor itself also works in Urdu

**Put it to work**
- Sign in with an email link; projects save to the cloud. Without an account they stay in the browser
- One-click publish to `bolsite.vercel.app/s/your-name`
- Contact form, menu ordering with a cart, bookings with free time slots, and a WhatsApp button
- An Inbox for messages, orders and bookings, with email notifications
- Visitor stats without cookies
- Export the site as one HTML file with no JavaScript

## How it works

The website is a JSON document. The AI never writes HTML: it calls tools that make small, checked edits to that document,
and React draws the result.

```mermaid
flowchart LR
  V["Voice"] --> T["Transcription<br/>browser or Whisper"]
  K["Typing or a click"] --> A
  T --> A["Agent<br/>/api/agent"]
  A <--> L["LLM on Groq<br/>gpt-oss-120b"]
  A --> C["Tool calls"]
  C --> Z{"Zod check<br/>and dry run"}
  Z -- "invalid: one retry" --> A
  Z -- valid --> P["Patches"]
  P --> S["Site JSON<br/>and undo history"]
  S --> R["Live preview"]
  S --> D[("Supabase or<br/>IndexedDB")]
  D -- publish --> W["Public site /s/name"]
  W -- "message, order, booking" --> I["Owner's Inbox"]
```

More in [docs/architecture.md](docs/architecture.md).

## Results

| | |
| --- | --- |
| Commands understood at the first attempt | 31 of 35 (88.6%): English 10/11, Roman Urdu 17/20, Urdu script 4/4 |
| Time from command to edits | median 0.8 s locally; 1.2 s on the live site |
| Automated tests | 273 unit and 54 end-to-end |
| Lighthouse, live landing page | mobile 78-81 performance, desktop 100; 100 for accessibility, best practices and SEO |

How these were measured, and their limits: [results/README.md](results/README.md).

## Tech stack

| Part | Choice |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript (strict) |
| Interface | Tailwind CSS 4, shadcn/ui on Base UI, Framer Motion |
| State and validation | Zustand, Zod |
| AI | Groq: `openai/gpt-oss-120b` with tool calling, `whisper-large-v3-turbo` for speech |
| Accounts and data | Supabase (Postgres, Auth, Realtime, Row Level Security) |
| Email | Resend |
| Hosting | Vercel (Hobby plan) |
| Tests | Vitest, Playwright |

Everything runs on free tiers.

## Run it locally

You need Node.js 22.12 or newer, and Google Chrome for the end-to-end tests.

```bash
git clone [GITHUB_LINK] bolsite
cd bolsite
npm install
cp .env.local.example .env.local   # then add your keys
npm run dev                        # http://localhost:3000
```

Only `GROQ_API_KEY` is needed to build sites by voice (free at https://console.groq.com). Without the Supabase values
BolSite runs in local-only mode: no sign-in, publishing or Inbox, and projects stay in the browser.

**To turn on accounts, publishing and the Inbox:**
1. Create a free Supabase project and copy its URL, anon key and service role key into `.env.local`.
2. In the Supabase SQL editor, run the files in `supabase/migrations/` in order, 0001 to 0006.
3. In Authentication → URL Configuration, set the site URL and add `http://localhost:3000/auth/callback` as a redirect URL.

### Environment variables

| Name | Needed for | Notes |
| --- | --- | --- |
| `GROQ_API_KEY` | AI and Whisper | Secret |
| `GROQ_MODEL`, `GROQ_WHISPER_MODEL` | | Optional; the defaults are in the stack table |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Accounts, cloud projects | Public by design; Row Level Security protects the data |
| `SUPABASE_SERVICE_ROLE_KEY` | Saving, publishing, forms, stats | **Secret, server only.** It bypasses Row Level Security |
| `RESEND_API_KEY` | Email notifications | Secret, optional |
| `EMAIL_FROM` | | Optional sender; needs a domain verified in Resend |
| `NEXT_PUBLIC_APP_URL` | Links in emails and previews | The app's public address |
| `IP_HASH_SALT` | Hashing visitor IPs | Optional; otherwise derived from the service role key |

### Commands

| Command | What it does |
| --- | --- |
| `npm test` / `npm run test:coverage` | Unit tests / with coverage |
| `npm run e2e` | End-to-end tests in Chrome |
| `npm run lint`, `npx tsc --noEmit` | Code checks |
| `npm run eval:agent` | Live accuracy test (uses Groq quota, see [results](results/README.md)) |
| `npm run eval:report` | Rebuild the accuracy tables, no network |
| `npm run check:rls` | Live database access check with two temporary users |
| `npm run build && npm run check:secrets` | Check that no key is in the browser files |

## Deploy

1. Push the repository to GitHub and import it at https://vercel.com/new.
2. Add the environment variables above, with `NEXT_PUBLIC_APP_URL` set to the deployed address.
3. Run the migrations on the Supabase project, if you have not already.
4. In Supabase, set the site URL to the deployed address and add `https://<address>/auth/callback` as a redirect URL.
5. Deploy. If the AI does not answer, look at the `/api/agent` logs in Vercel.

Vercel's Hobby plan is for non-commercial use only. Custom domains are planned but not built: [docs/custom-domains.md](docs/custom-domains.md).

## Limitations

- **Free AI quota.** Groq allows 8,000 tokens a minute, and a command uses about 4,100, so all users together get about
  two commands a minute. At the limit, a command with several parts can be applied only partly.
- **Small evaluation.** 35 typed commands, 4 of them in Urdu script. Speech recognition accuracy has not been measured.
- **Voice support varies.** Built-in recognition needs Chrome or Edge; other browsers use Whisper.
- **Email.** Until a domain is verified in Resend, notifications only reach the Resend account's own address.
- **No online payments.** Orders are requests that the owner confirms.
- **Bookings.** Two people booking the same slot at the same instant could both succeed.
- **Shared domain.** Published sites live on BolSite's own domain. This and other open risks are in the
  [security review](docs/security-review.md).
- Images are placeholders from Picsum; there is no image upload.

## Documentation

| File | For |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | How it works and why |
| [docs/fyp-outline.md](docs/fyp-outline.md) | Final year project report outline |
| [results/README.md](results/README.md) | Every measured number |
| [docs/security-review.md](docs/security-review.md) | Security checks, fixes and open risks |
| [docs/custom-domains.md](docs/custom-domains.md) | Plan for custom domains |
| [docs/launch/](docs/launch/launch-kit.md) | Demo script and launch texts |
| [CLAUDE.md](CLAUDE.md) | Detailed notes for developers |
