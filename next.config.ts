import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Two root layouts (BolSite app + published sites), so unmatched URLs need app/global-not-found.tsx.
  experimental: { globalNotFound: true },
  // Keep the dev badge away from the command composer in the bottom-left.
  devIndicators: { position: "bottom-right" },
  // Baseline security headers for the app and published sites (docs/security-review.md). A script CSP is a
  // follow-up: with Cache Components it needs per-request nonces.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // No framing: stops clickjacking of the editor, the inbox and published sites' order/booking forms.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // The editor needs the microphone; nothing needs camera, location or payments.
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=(), usb=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
