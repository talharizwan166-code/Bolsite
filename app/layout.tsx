import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { siteFontVariables } from "@/lib/fonts";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

/** Public origin for absolute URLs (Open Graph). Vercel sets VERCEL_PROJECT_PRODUCTION_URL; locally it is localhost. */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL
  ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "BolSite: speak, and your website appears",
  description: "A voice-controlled website builder. Describe your site in English or Urdu and watch it build live.",
  applicationName: "BolSite",
  authors: [{ name: "Talha Rizwan", url: "https://talharizwan.dev/" }],
  openGraph: {
    type: "website",
    siteName: "BolSite",
    title: "BolSite: speak, and your website appears",
    description: "A free voice website builder for English and Urdu. Speak, and your site builds live.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#17121f" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // next-themes sets the "dark"/"light" class before paint; suppressHydrationWarning covers that one attribute.
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} ${siteFontVariables} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <TooltipProvider delay={300}>{children}</TooltipProvider>
          <Toaster position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
