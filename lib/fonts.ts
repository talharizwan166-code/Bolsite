import { Inter, Nunito, Playfair_Display, Poppins, Roboto_Mono } from "next/font/google";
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

/** Class names that register every site font's CSS variable. Put on <html>. */
export const siteFontVariables = [inter, poppins, playfair, nunito, robotoMono]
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
