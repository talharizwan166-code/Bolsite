import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Two root layouts (BolSite app + published sites), so unmatched URLs need app/global-not-found.tsx.
  experimental: { globalNotFound: true },
  // Keep the dev badge away from the command composer in the bottom-left.
  devIndicators: { position: "bottom-right" },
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
