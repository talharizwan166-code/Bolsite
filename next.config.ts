import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
  // Temporary until the Week 5 landing page: send "/" to the editor.
  // Done here (307) rather than redirect() in a page, which trips Cache Components' instant validation.
  async redirects() {
    return [{ source: "/", destination: "/editor", permanent: false }];
  },
};

export default nextConfig;
