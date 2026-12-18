import type { CSSProperties } from "react";
import type { RadiusKey, SectionStyle, Theme } from "@/types/site";
import { FONT_STACK } from "@/lib/fonts";
import { readableOn } from "@/lib/color";

const RADIUS_PX: Record<RadiusKey, string> = {
  none: "0px",
  sm: "6px",
  md: "10px",
  lg: "16px",
  full: "9999px",
};

/** Theme → CSS variables applied on the renderer root. Every section reads only these. */
export function themeToCssVars(theme: Theme): CSSProperties {
  const radius = RADIUS_PX[theme.radius];
  return {
    "--site-primary": theme.primary,
    "--site-primary-fg": readableOn(theme.primary),
    "--site-secondary": theme.secondary,
    "--site-bg": theme.background,
    "--site-text": theme.text,
    "--site-font": FONT_STACK[theme.font],
    "--site-radius": radius,
    // Cards and images should never become pills, even when buttons are "full".
    "--site-radius-card": theme.radius === "full" ? "24px" : radius,
  } as CSSProperties;
}

export const PADDING_CLASS: Record<SectionStyle["padding"], string> = {
  sm: "py-6 @3xl:py-8",
  md: "py-12 @3xl:py-16",
  lg: "py-16 @3xl:py-24",
};

export const ALIGN_TEXT: Record<SectionStyle["align"], string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

export const ALIGN_ITEMS: Record<SectionStyle["align"], string> = {
  left: "items-start",
  center: "items-center",
  right: "items-end",
};

export const ALIGN_JUSTIFY: Record<SectionStyle["align"], string> = {
  left: "justify-start",
  center: "justify-center",
  right: "justify-end",
};
