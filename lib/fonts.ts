import { Inter, Noto_Naskh_Arabic, Noto_Nastaliq_Urdu, Nunito, Playfair_Display, Poppins, Roboto_Mono } from "next/font/google";
import type { FontKey } from "@/types/site";

const inter = Inter({ subsets: ["latin"], variable: "--font-site-inter", display: "swap", preload: false });
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-site-poppins",
  preload: false,
  display: "swap",
});
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-site-playfair", display: "swap", preload: false });
const nunito = Nunito({ subsets: ["latin"], variable: "--font-site-nunito", display: "swap", preload: false });
const robotoMono = Roboto_Mono({ subsets: ["latin"], variable: "--font-site-roboto-mono", display: "swap", preload: false });

// Urdu sites: Nastaliq (the traditional Urdu script style) for headings, Naskh (more readable at small sizes) for body text.
const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-site-nastaliq", display: "swap", preload: false });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], weight: ["400", "600", "700"], variable: "--font-site-naskh", display: "swap", preload: false });

export const URDU_HEADING_STACK = "var(--font-site-nastaliq), var(--font-site-naskh), serif";
export const URDU_BODY_STACK = "var(--font-site-naskh), system-ui, sans-serif";

/** Class names that register every site font's CSS variable. Put on <html>. */
export const siteFontVariables = [inter, poppins, playfair, nunito, robotoMono, nastaliq, naskh]
  .map((f) => f.variable)
  .join(" ");

/** CSS font-family value for a theme font key. */
export const FONT_STACK: Record<FontKey, string> = {
  inter: "var(--font-site-inter), system-ui, sans-serif",
  poppins: "var(--font-site-poppins), system-ui, sans-serif",
  playfair: "var(--font-site-playfair), Georgia, serif",
  nunito: "var(--font-site-nunito), system-ui, sans-serif",
  "roboto-mono": "var(--font-site-roboto-mono), ui-monospace, monospace",
};

export const FONT_LABEL: Record<FontKey, string> = {
  inter: "Inter",
  poppins: "Poppins",
  playfair: "Playfair Display",
  nunito: "Nunito",
  "roboto-mono": "Roboto Mono",
};
