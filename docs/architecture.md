# BolSite architecture

All numbers come from [results/README.md](../results/README.md).

## The main decision: the site is JSON, edited with tools

An AI website builder can ask the model for the whole page as HTML after every request. BolSite does not. A site is a JSON
document (`SiteSchema`): a name, a theme, and a list of typed sections such as hero, menu, contact and booking. The model
can only call 18 tools: 16 edits (`add_section`, `update_section_props`, `set_theme`...), `undo`, and `ask_clarification`.

For "make the logo bigger" the model returns only this:

```json
{ "op": "update_section_props", "args": { "sectionId": "sec_nav01", "props": { "logoSize": "lg" } } }
```

| | Regenerate the HTML | Edit JSON with tools (BolSite) |
| --- | --- | --- |
| **Cost** | The model writes the whole page again for every change | It writes one small edit. The sample bakery is about 2.4 KB of JSON; the same site exported as HTML is 46 KB |
| **Speed** | Grows with the size of the page | Median 0.8 s per command locally, 1.2 s on the live site |
| **Undo** | Needs a copy or a diff of the page | Each command is one step in a history of 50 |
| **Safety** | Generated HTML can contain scripts or broken markup | The model cannot produce HTML. Every edit is checked before it is applied |
| **Consistency** | Untouched parts can change | Only the named section changes |
| **Limit** | Any design is possible | Only the 11 section types and options that BolSite supports |

The left column is reasoning, not a measurement: no HTML-regenerating version was built to compare against. Of the 46 KB,
28 KB is CSS, which a model might write more briefly.

**What it costs.** The section list and tool definitions go with every request, so a command uses about 4,100 tokens, nearly
all of them input. Building a new site uses about 5,400 (measured 20 December 2026). On Groq's free tier (8,000 tokens a minute), this is what limits use.

### Does it work?

| Language | Correct at the first attempt |
| --- | --- |
| English | 10/11 (90.9%) |
| Roman Urdu | 17/20 (85.0%) |
| Urdu script | 4/4 (100%) |
| **All** | **31/35 (88.6%)** |

Latency over those 35 commands: median 831 ms, average 933 ms, p95 2,666 ms. After fixes all 35 pass, but the fixes were
made using those commands, so 31/35 is the fairer figure. The four first failures:

| Command | What happened | Fix |
| --- | --- | --- |
| "add a menu with 4 cakes and make the whole site darker" | Only the menu was added: the model made one tool call per turn | Follow-up turns for commands with several parts |
| "menu mein teen cheezein aur daalo" (add three items) | Two items instead of three | Up to two follow-up turns |
| "rang neela kar do" (make the colour blue) | It asked which colour instead of acting | A clearer rule in the prompt |
| "wapas karo" (undo) | Network error reaching Groq | None needed; it passed when re-run |

The first two failed again on the live site when commands were 20 s apart, and passed 75 s apart. The likely cause is the
token limit refusing the follow-up call; the agent then keeps the part it has.

## One command, step by step

```mermaid
sequenceDiagram
  actor U as User
  participant E as Editor
  participant A as /api/agent
  participant G as Groq
  U->>E: "logo bara karo"
  opt Whisper engine
    E->>A: audio to /api/transcribe, text back
  end
  E->>A: command, site JSON, selection, last 6 commands
  A->>G: prompt and tools
  G-->>A: tool calls
  A->>A: fix image links and phone numbers, Zod check, dry run
  opt An edit is invalid
    A->>G: the errors, once
    G-->>A: corrected calls
  end
  A-->>E: checked edits
  E->>E: check again, apply as one undo step, animate
```

1. **Listen.** `lib/voice/` handles the microphone. The browser engine shows words live; Whisper records and uploads a clip.
2. **Understand.** `lib/agent.ts` sends a shortened copy of the site and what "it" refers to: the selected element, or the
   last edited section. `lib/ai.ts` is the only file that talks to the AI provider, so changing provider means changing one file.
3. **Check.** Each call is validated with Zod and tried on a copy of the site. If anything fails, the model gets one chance
   to correct it; after that the whole command is rejected and nothing changes.
4. **Correct sizes.** `lib/size-rules.ts` makes "bigger" exactly one step, whatever the model chose.
5. **Apply.** `lib/operations.ts` holds pure functions that return a new site. `lib/store.ts` applies them all or not at all.
6. **Draw.** `components/renderer/` draws the JSON. The editor, project cards, published sites and exports share the same sections.

The message shown after a command is written from the edits themselves, never from the model's text.

## Accounts, publishing and business features

```mermaid
flowchart TB
  subgraph Owner
    ED["Editor"]
    IN["Inbox and Stats"]
  end
  subgraph Visitor
    PS["Published site /s/name"]
  end
  subgraph S["Next.js server"]
    PR["/api/projects"]
    PB["publish"]
    PUB["/api/public/*"]
  end
  DB[("Supabase Postgres<br/>Row Level Security")]
  ED -- save --> PR --> DB
  ED -- publish --> PB -- snapshot --> DB
  DB -- cached page --> PS
  PS -- "message, order, booking, view" --> PUB --> DB
  PUB -- after the reply --> M["Email via Resend"]
  DB -- "Realtime, owner's rows only" --> IN
```

| Feature | How it works |
| --- | --- |
| **Projects** | One interface (`lib/project-repo.ts`) with two stores: IndexedDB when signed out, Supabase when signed in. The server validates each cloud save. If another tab saved first, the user chooses which version to keep |
| **Sign-in** | Supabase email links. Google appears only if it is enabled in Supabase |
| **Publish** | Copies the saved site into a separate snapshot, so later edits stay private until "Update live site". Pages are cached and refreshed on publish |
| **Contact, orders, bookings** | One public endpoint. Order prices are worked out on the server from the published menu, never taken from the browser. Booking times are re-checked, in Pakistan time |
| **Inbox** | New items arrive live, with a check every 60 s as a backup |
| **WhatsApp** | A chat button, "send order on WhatsApp", and ready-made replies from the Inbox. These open WhatsApp links; no WhatsApp API is used |
| **Stats** | Daily totals only. No cookies; visitor hashes change every day and are then deleted |

### Database

| Table | Holds | Who can read it |
| --- | --- | --- |
| `profiles` | One row per user | The user |
| `projects` | Draft site, published snapshot, address | The owner |
| `submissions` | Messages, orders, bookings | The owner of the site |
| `page_views` | Daily totals per site | The owner of the site |
| `page_view_visitors` | Today's visitor hashes | Nobody; server only |

Anonymous visitors cannot read any table. The server reads published sites for them and returns only the snapshot.

## Security in short

The full [security review](security-review.md) lists every finding, fix and open risk.

- Row Level Security on every table, checked live with two users: 33 of 33 checks passed on 22 December 2026.
- Keys stay on the server, and a script scans the browser files for them.
- Links are limited to safe types and images to https, because published sites share BolSite's domain.
- Public forms have a honeypot, a 3-second minimum fill time and rate limits. IP addresses are stored only as salted hashes.
- The two AI routes are limited per visitor.

**Main open risks:** published sites share the app's domain, there is no script Content-Security-Policy yet, and the AI
limits are counted per server instance rather than globally.

## Trade-offs

| Choice | Gained | Given up |
| --- | --- | --- |
| Fixed section types | Reliable edits, good-looking results | Free-form layouts |
| Free tiers only | No running cost | About two commands a minute across all users |
| Editor works without an account | Anyone can try it at once | The AI routes are public, so they need rate limits |
| Published sites at `/s/name` | Nothing to set up | Weaker isolation than separate domains |
| Server checks what the client also checks | The browser is never trusted | Some repeated work |
