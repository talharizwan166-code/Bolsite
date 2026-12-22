# BolSite security review (Prompt 12.3)

Date: 22 December 2026. Scope: the Weeks 9-12 backend (Supabase auth, cloud projects, publishing, public form,
order, booking and stats endpoints, inbox, email) and the parts of the editor that touch it. Reviewed by reading every
route and migration, then checked with live tests against the real Supabase project (temporary accounts, cleaned up).

**Summary.** No data leak between owners was found: every table's Row Level Security held in a 33-check, two-user live
test. Two high-severity issues were found and fixed (public AI routes without rate limits; script links on published
sites), plus three medium/low ones. Secrets are not in the browser bundles (checked on a production build).
Remaining risks are listed at the end with what fixing them would take.

## How to re-run the checks

| Check | Command | What it proves |
| --- | --- | --- |
| RLS, two users | `npm run check:rls` | 33 checks: owner / other owner / anonymous on every table and function (live; makes and deletes temporary users) |
| No secrets in the client | `npm run build && npm run check:secrets` | The actual secret values from `.env.local`, their variable names and key prefixes (gsk_, re_, sb_secret_, service-role JWT) appear in none of the 150+ files a browser can download or the prerendered pages |
| Unit tests | `npm test` | Validation, honeypot, rate limits, slot/order checks, safe links, AI route limits, bot filtering |
| End-to-end | `npm run e2e` | Logged-out behaviour of every page, 404s for unknown sites, export without secrets |

## Findings and fixes

### 1. HIGH (fixed): `/api/agent` and `/api/transcribe` had no rate limit
Anyone can use the editor without an account, so both routes are public. One client could have used up the shared
Groq free quota (about 100 commands a day) for every user. Prompt 7.3 (production hardening) was not part of this run,
so the limiter it describes was missing.
**Fix:** per-IP limits (hashed IP): agent 12 per minute and 150 per day, transcribe 20 per minute, answered with HTTP 429 +
`Retry-After` in the shape the editor already shows as a friendly toast. The agent route also refuses bodies over
200 KB before reading them. Test: `tests/safe-url.test.ts` ("the public AI routes are rate-limited per IP").

### 2. HIGH (fixed): `javascript:` links on published sites
Navbar and footer links were any string. Published sites are served from BolSite's own domain (`/s/<slug>`), so a
`javascript:` link (from a prompt-injected AI edit, an imported `.json` file or a malicious owner) would run script as
BolSite for whoever clicks it, including a signed-in owner of another site, whose session could then be used.
**Fix:** `lib/safe-url.ts`. The schema accepts only http(s), mailto:, tel:, sms:, WhatsApp, `#anchors` and `/paths`
(control characters stripped first, so `java\tscript:` is caught), and images must be https. The renderer also
neutralises unsafe hrefs (`#`) and skips non-https images, so a site saved before the fix cannot run script either.
Tests: `tests/safe-url.test.ts`.

### 3. MEDIUM (fixed): no security headers
**Fix (`next.config.ts`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'`
(no clickjacking of the editor, inbox, or a published site's order and booking forms), `base-uri 'self'`,
`object-src 'none'`, `Referrer-Policy: strict-origin-when-cross-origin`, and a Permissions-Policy that allows the
microphone only for BolSite itself. HSTS is added by Vercel on its domains.

### 4. LOW (fixed): AI configuration details shown to anonymous visitors
With a missing or rejected Groq key, the routes answered "GROQ_API_KEY is not set. Add it to .env.local…" to anyone.
**Fix:** `AIError.publicMessage`; in production the browser gets "The AI service is not set up on this server yet",
and the detail stays in the server log. (The bundle scan found the variable name in an editor error-matching pattern,
which has been removed, so the scan now passes with no exceptions.)

### 5. LOW (fixed during 12.2): edits made while a project was loading were silently lost
Not a security issue but an integrity one: on opening the editor, a spoken command or click could be applied to the
placeholder site and then overwritten by the saved project. The editor is now inert until the project is open, and
commands, Export, Publish and New site wait for it.

## Checked and fine

**Row Level Security** (live, `npm run check:rls`, 33/33):

| Table / function | Owner | Other owner | Anonymous | Notes |
| --- | --- | --- | --- | --- |
| profiles | read, update own | nothing | nothing | rows created by a `security definer` trigger with `search_path = ''` |
| projects | read, delete own; update only `notify_email` | nothing | nothing (published sites are read on the server, published rows only) | create/save go through the API, which validates the whole site with Zod first |
| submissions | read, delete own; update only `status` | nothing | nothing; no direct inserts by anyone | inserts only through the public API (service role) after validation, spam checks and rate limits |
| page_views | read own | nothing | nothing | nobody writes directly |
| page_view_visitors | nothing | nothing | nothing | server only; deleted daily |
| record_page_view() | cannot call | cannot call | cannot call | `security definer`, `search_path = ''`, service role only |

Realtime (Inbox) uses the same RLS: in the 11.2 live test an owner received only their own new submissions.

**Public endpoints (`/api/public/*`):**

| Endpoint | Validation | Rate limit | Size limit | Leaks |
| --- | --- | --- | --- | --- |
| `POST sites/[slug]/submissions` | Zod per kind (contact / order / booking); orders priced from the published menu; booking slot re-checked | 5 per IP per 10 min, 100 per site per day (counted in the database, so global) | 20 KB body; 20 KB `data` check in Postgres | answers only `{ ok }` or an error code; spam gets a fake "ok"; JSON from another origin refused; no CORS headers |
| `GET sites/[slug]/slots` | section id + bookable date | 60 per minute per IP (per instance) | query only | times and durations only, never names or phones |
| `POST sites/[slug]/view` | 1 KB text body, referrer reduced to a domain | 30 per minute per visitor per site (per instance) | 1 KB | always `204` with no body |

Also: honeypot field and 3-second minimum fill time on every form; IPs stored only as salted SHA-256 hashes (salt
derived from the service-role key unless `IP_HASH_SALT` is set); visitor hashes rotate daily; bots are not counted.

**Signed-in API routes** (`/api/projects`, `/api/projects/[id]`, `/api/projects/[id]/publish`, `/api/slugs/[slug]`):
every one checks the user with `supabase.auth.getUser()` (verified with Supabase, not just read from the cookie),
scopes every service-role query to `owner_id`, validates bodies with Zod and caps them (1 MB per project, 200 projects
per user). Cross-site request forgery: Supabase's cookies are `SameSite=Lax`, so a cross-site POST does not carry the
session; PUT and DELETE cannot be sent by HTML forms.

**Auth:** magic links use PKCE; `/auth/callback` redirects only to same-site paths (`safeNext`, unit-tested against
`//evil.example`, `/\evil`, control characters); the proxy refreshes sessions and skips public routes.

**Secrets:** the service-role key is used only in `lib/supabase/admin.ts` (`import "server-only"`, so importing it from
client code fails the build); the Groq key only in `lib/ai.ts`; the Resend key only in `lib/email.ts`. None of their
values, names or prefixes are in the client bundle (`npm run check:secrets` on the production build: PASS).

**Email:** everything a visitor typed is HTML-escaped (snapshot-tested), the subject is forced to one line (no header
injection), the visitor's address is only used as `reply_to`, and notification failures are logged without
personal data.

**Rendering:** all site text is rendered by React (escaped); the AI never produces HTML; exported files contain no
script.

## Remaining risks (not fixed, with what it would take)

1. **In-memory limits are per server instance.** On Vercel each warm function keeps its own counters, so the AI,
   slots and view limits slow one client down but are not global. Form submissions are already limited globally
   (counted in Postgres). A global limit needs a shared store (e.g. an Upstash Redis free tier, or a small Postgres
   table) and would be the next step if the app gets real traffic.
2. **No script Content-Security-Policy.** With Cache Components, a script CSP needs per-request nonces (proxy + every
   page dynamic). The safe-link fix, React escaping and `object-src 'none'` cover the known injection paths.
3. **Published sites share BolSite's origin.** A future bug that let script into a published page would run as BolSite.
   Serving published sites from a separate domain (e.g. `*.bolsite.site`, see `docs/custom-domains.md`) would isolate
   them completely.
4. **The Supabase session cookie is readable by JavaScript** (how `@supabase/ssr` works), so any XSS would expose it. This
   is why finding 2 was rated high.
5. **Two visitors booking the same slot at the same moment** could both succeed (check-then-insert). A unique partial
   index on `(project_id, data->>'section', data->>'date', data->>'time')` for active bookings would make it impossible;
   it needs a migration.
6. **No self-service account deletion.** Owners can delete sites and messages; deleting the account itself is by request
   (stated on `/privacy`). A "Delete my account" button needs a server route that calls `auth.admin.deleteUser` (all
   data cascades).
7. **`x-forwarded-for` is trusted for the client IP.** Correct on Vercel (its proxy sets the header); behind another
   proxy, use that proxy's trusted header.
8. **Resend without a verified domain** only delivers to the Resend account's own address; owners with other addresses
   get no email until a domain is verified (no data risk).

## Privacy

`/privacy` (linked from the landing page footer and the sign-in page) explains in plain words what BolSite and
published sites store, who processes it (Supabase, Groq, Resend, Vercel), how long it is kept, and the choices users
have.
