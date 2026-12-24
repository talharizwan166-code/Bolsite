# Lighthouse: live production site (Prompt 8.1)

https://bolsite.vercel.app/ (landing page), Lighthouse 13.9.1, headless Chrome, 2026-12-24.

| Run | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|-----|-------------|---------------|----------------|-----|-----|-----|-----|
| Mobile #1 | 78 | 100 | 100 | 100 | 0.9 s | 1,000 ms | 0 |
| Mobile #2 | 81 | 100 | 100 | 100 | 1.0 s | 790 ms | 0 |
| Mobile #3 | 79 | 100 | 100 | 100 | 0.9 s | 880 ms | 0 |
| Desktop preset | 100 | 100 | 100 | 100 | 0.3 s | 60 ms | 0 |

Mobile performance is lower than the 91-93 of 2026-12-20 below. Content appears quickly (LCP about 1 s); the points are lost on
blocking time. The runs are not directly comparable: Lighthouse 13 instead of 12, the deployed site instead of a local
build, and Lighthouse rated this computer slow (benchmark index 820-1050), which inflates blocking time. Whether the
page itself also got heavier was not measured.

Reproduce: `npx lighthouse https://bolsite.vercel.app/ --only-categories=performance,accessibility,best-practices,seo`
(add `--preset=desktop` for desktop).

# Lighthouse: landing page (Prompt 5.2)

Production build (`npm run build && npx next start`), Lighthouse 12, headless Chrome, 2026-12-20.

| Run | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|-----|-------------|---------------|----------------|-----|-----|-----|-----|
| Mobile (default throttling) #1 | 91 | 100 | 100 | 100 | 2.9 s | 230 ms | 0 |
| Mobile #2 | 93 | 100 | 100 | 100 | 2.9 s | 140 ms | 0 |
| Desktop preset | 100 | 100 | 100 | 100 | 0.6 s | 0 ms | 0 |

What it took (first mobile run was 75 / 96 / 100 / 100):
- The hero demo (site renderer + Framer Motion) loads when the browser is idle; a static poster of the same size shows first (`components/landing/LazyDemo.tsx`).
- The five site fonts are no longer preloaded on every page (`preload: false` in `lib/fonts.ts`); only the UI font is.
- Filled brand buttons use a darker `--brand-fill` so white text reaches 4.5:1; faint decorative text was darkened.

Reproduce: `npm run build && npx next start -p 3200`, then `npx lighthouse http://localhost:3200/ --only-categories=performance,accessibility,best-practices,seo`.

# Lighthouse: exported site (Prompt 7.2)

The sample bakery exported with **Export → Download HTML** (46 KB, no JavaScript), served as a static file, Lighthouse 12.

| Run | Performance | Accessibility | Best practices | SEO | FCP | LCP | TBT | CLS |
|-----|-------------|---------------|----------------|-----|-----|-----|-----|-----|
| Mobile #1 | 92 | 100 | 100 | 100 | 0.9 s | 3.3 s | 70 ms | 0.019 |
| Mobile #2 | 92 | 100 | 100 | 100 | 0.9 s | 3.3 s | 120 ms | 0.019 |
| Mobile #3 | 88 | 100 | 100 | 100 | 0.8 s | 3.3 s | 220 ms | 0.019 |
| Desktop preset | 96 | 100 | 100 | 100 | 0.2 s | 1.5 s | 0 ms | 0.001 |

Mobile performance is 88–92: the LCP is the hero photo, which Picsum serves through a redirect to its CDN, and TBT varies from run to
run on this machine although the page has no scripts. With a real photo on the same host as the page it would be faster.
First run was 85 / 96 / 96 / 100; what it took:
- Hero image `loading="eager"` + `fetchpriority="high"`, preloaded from `<head>` with a half-size `srcset` for Picsum, plus
  preconnects to picsum.photos and its CDN.
- `--site-primary-text`: the theme primary, darkened/lightened just enough for 5.5:1, used wherever primary is small text.
- Inline SVG favicon (no favicon.ico 404); unused `@property` / `@keyframes` pruned from the inlined CSS (35 KB → 28 KB).

Reproduce: export a site, put the file in a `public/` folder of the dev server (or any static server), run
`npx lighthouse http://localhost:3000/<file>.html --only-categories=performance,accessibility,best-practices,seo`.

# Lighthouse: published page /s/[slug] (Prompt 10.1)

The sample bakery published by a test account, production build (`next start`), Lighthouse 12, 2026-12-21.
This machine measured slower than on 2026-12-20: the **landing page itself scored 84 / 84** on mobile in the same
session (91–93 the day before), with a CPU benchmark index of ~750–980.

| Run | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|-----|-------------|---------------|----------------|-----|-----|-----|-----|
| Mobile #1 | 84 | 100 | 100 | 100 | 3.2 s | 380 ms | 0 |
| Mobile #2 | 81 | 100 | 100 | 100 | 3.5 s | 400 ms | 0 |
| Mobile #3 | 77 | 100 | 100 | 100 | 3.3 s | 590 ms | 0 |
| Desktop preset | 96 | 100 | 100 | 100 | 1.4 s | 30 ms | 0 |
| (same session) landing page, mobile | 84 | | | | 1.1 s | 630 ms | |

**Mobile is below the 90 target on this machine.** First run was 78 / 98 / 100 / 100 (desktop 88). What it took to get here:
- Published sites have their **own root layout** (`app/s/[slug]/layout.tsx`): no theme switcher, toasts or tooltips, and
  `<html lang dir>` from the site. The BolSite app moved to the `(app)` route group; `app/global-not-found.tsx` serves 404s.
- The page renders `StaticSite` as **Server Components**: no framer-motion; only the typing text and contact form are
  client islands (Typed no longer imports framer-motion).
- Hero image preloaded with `fetchpriority=high`, preconnects to Picsum and its CDN, `width`/`height` on images, `<main>` landmark.

What is left: React still hydrates the whole document (~0.65 s of script on a 4× slowed CPU), and the hero photo comes
from Picsum through a cross-origin redirect (LCP 3.2–3.5 s). Serving images through Next's image optimizer would fix the
second but uses Vercel's limited free image quota, so it was not done. On a machine where the landing page scores 91–93,
expect the published page around the high 80s.

Reproduce: publish a site, `npm run build && npx next start -p 3200`, then
`npx lighthouse http://localhost:3200/s/<slug> --only-categories=performance,accessibility,best-practices,seo`.
