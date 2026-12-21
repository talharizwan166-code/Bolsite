import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

/**
 * 404 for URLs that match no route. Needed because the app has two root layouts
 * (app/(app)/layout.tsx for BolSite, app/s/[slug]/layout.tsx for published sites).
 */
export const metadata: Metadata = { title: "Page not found · BolSite", robots: { index: false } };

export default function GlobalNotFound() {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="grid min-h-full place-items-center bg-white p-8 text-center text-neutral-900">
        <main className="max-w-md space-y-4">
          <p className="text-sm font-medium tracking-wide text-neutral-500 uppercase">404</p>
          <h1 className="text-3xl font-bold">Page not found</h1>
          <p className="text-neutral-600">This page does not exist.</p>
          <Link href="/" className="inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
            Go to BolSite
          </Link>
        </main>
      </body>
    </html>
  );
}
