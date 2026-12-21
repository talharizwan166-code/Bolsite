/** Public origin for absolute URLs (Open Graph). Vercel sets VERCEL_PROJECT_PRODUCTION_URL; locally it is localhost. */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
