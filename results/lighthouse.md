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
