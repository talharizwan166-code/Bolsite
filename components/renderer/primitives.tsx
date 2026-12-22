/* eslint-disable @next/next/no-img-element -- the renderer must also work in exported static HTML, so it uses plain <img>. */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { SectionStyle } from "@/types/site";
import { ALIGN_TEXT } from "@/lib/theme";
import { picsumSrcSet } from "@/lib/images";
import { isSafeImageUrl } from "@/lib/safe-url";

/** Shared max-width wrapper so every section lines up on the same grid. */
export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-5 @3xl:px-10", className)}>{children}</div>;
}

export function SectionTitle({
  children,
  align,
  eyebrow,
}: {
  children: ReactNode;
  align: SectionStyle["align"];
  eyebrow?: string;
}) {
  return (
    <div className={cn("mb-10 @3xl:mb-14", ALIGN_TEXT[align])}>
      {eyebrow && (
        <p className="mb-3 text-xs font-semibold tracking-[0.18em] uppercase" style={{ color: "var(--site-primary-text)" }}>
          {eyebrow}
        </p>
      )}
      <h2 className="text-3xl leading-tight font-bold tracking-tight text-balance @3xl:text-4xl">{children}</h2>
    </div>
  );
}

export function SiteButton({
  children,
  variant = "solid",
  className,
  type = "button",
}: {
  children: ReactNode;
  variant?: "solid" | "outline";
  className?: string;
  type?: "button" | "submit";
}) {
  const solid = variant === "solid";
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold transition-[transform,filter] duration-200 hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0",
        className,
      )}
      style={{
        borderRadius: "var(--site-radius)",
        background: solid ? "var(--site-primary)" : "transparent",
        color: solid ? "var(--site-primary-fg)" : "var(--site-primary-text)",
        border: "1.5px solid var(--site-primary)",
        boxShadow: solid ? "0 8px 24px -10px var(--site-primary)" : undefined,
      }}
    >
      {children}
    </button>
  );
}

/** `priority` for the above-the-fold image (hero): loads eagerly and first, for a fast Largest Contentful Paint. */
export function SiteImage({
  src,
  alt,
  className,
  priority = false,
  sizes = "(max-width: 768px) 100vw, 50vw",
}: {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  if (!isSafeImageUrl(src)) return null; // https only (see lib/safe-url.ts)
  const srcSet = picsumSrcSet(src);
  // Picsum URLs end in /<width>/<height>: give the browser the aspect ratio up front (no layout shift).
  const size = /\/(\d{2,4})\/(\d{2,4})(?:[?#].*)?$/.exec(src);
  return (
    <img
      src={src}
      srcSet={srcSet}
      width={size ? Number(size[1]) : undefined}
      height={size ? Number(size[2]) : undefined}
      sizes={srcSet ? sizes : undefined}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={cn("h-full w-full object-cover", className)}
      style={{ borderRadius: "var(--site-radius-card)" }}
    />
  );
}

/** Muted text colour derived from the theme text colour. */
export const muted = { color: "color-mix(in oklab, var(--site-text) 68%, transparent)" } as const;

/** A soft tinted surface derived from the theme secondary colour. */
export const tint = {
  background: "color-mix(in oklab, var(--site-secondary) 45%, var(--site-bg))",
  borderRadius: "var(--site-radius-card)",
} as const;
