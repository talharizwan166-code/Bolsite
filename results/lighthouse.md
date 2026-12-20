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
