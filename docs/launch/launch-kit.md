# Launch kit

Replace `[GITHUB_LINK]` before posting. Numbers come from [results/README.md](../../results/README.md).

## LinkedIn post

> I built a website builder you talk to.
>
> It's called BolSite ("bol" means "speak" in Urdu). You hold a button and say "make a website for my bakery with a pink
> theme". The site builds in front of you. Then you keep talking: "make the logo bigger", or "rang neela kar do".
>
> It works in English, Urdu and Roman Urdu. You can publish in one click, and customer messages, orders and bookings arrive in your inbox.
>
> The part I learned most from: the AI never writes HTML. It can only make small, checked edits to a structured document.
> That keeps it fast, and every change can be undone.
>
> In my test of 35 commands, it got 31 right the first time, usually in about a second. It isn't perfect: it runs on free
> AI limits, so it can be slow when it's busy.
>
> This is my final year project. Try it, and tell me what it gets wrong, especially in Urdu.
>
> Live: https://bolsite.vercel.app
> Code: [GITHUB_LINK]
>
> #buildinpublic #webdevelopment #AI #Pakistan

## Product Hunt

**Tagline**

> Speak in English or Urdu, and your website appears

**Description**

> Describe your business out loud and BolSite builds your website live. Keep editing by voice in English, Urdu or Roman Urdu, undo anything, then publish in one click. Orders, bookings and messages arrive in your inbox. Free, and no account needed to try it.

Before launching there: the free AI quota handles about two commands a minute for all visitors together, so a busy launch
day would show most people a "busy" message. Raise the Groq limit first. Vercel's Hobby plan is also for non-commercial use only.

## Portfolio entry (talharizwan.dev)

> **BolSite: a voice-controlled website builder**
> Build and edit a website by speaking English, Urdu or Roman Urdu, then publish it and receive orders, bookings and
> messages. The AI makes small, validated edits to a JSON document instead of writing HTML, so changes are fast and can be undone.
> Correct on 31 of 35 test commands at the first attempt.
> *Next.js, TypeScript, Groq, Supabase, Vercel*
> [Live site](https://bolsite.vercel.app) · [Code]([GITHUB_LINK])

## CV bullet

> Built and deployed BolSite, a voice-controlled website builder for English, Urdu and Roman Urdu (Next.js, TypeScript, Groq, Supabase): 88.6% of 35 test commands correct at the first attempt, 0.8 s median response, 327 automated tests.

If asked: 88.6% is 31 of 35 typed commands, the median was measured on a local server (1.2 s on the live site, 12 commands),
and 327 is 273 unit tests plus 54 end-to-end tests.
