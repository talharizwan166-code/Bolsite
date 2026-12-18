import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { siteFontVariables } from "@/lib/fonts";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "BolSite: speak, and your website appears",
  description: "A voice-controlled website builder. Describe your site in English or Urdu and watch it build live.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Dark by default (editor chrome); a light toggle comes with the Week 5 polish.
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable} ${siteFontVariables} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <TooltipProvider delay={300}>{children}</TooltipProvider>
        <Toaster theme="dark" position="bottom-right" />
      </body>
    </html>
  );
}
