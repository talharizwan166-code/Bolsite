"use client";

import { AlertTriangle, Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { contrastRatio } from "@/lib/color";
import { FONT_LABEL, FONT_STACK } from "@/lib/fonts";
import { FONT_KEYS, RADIUS_KEYS } from "@/lib/schema";
import { useEditorStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import type { Theme } from "@/types/site";

type Palette = { name: string } & Pick<Theme, "primary" | "secondary" | "background" | "text">;

export const PALETTES: Palette[] = [
  { name: "Rose", primary: "#DB2777", secondary: "#FBCFE8", background: "#FFF7FA", text: "#3B0A24" },
  { name: "Ocean", primary: "#2563EB", secondary: "#BFDBFE", background: "#F8FAFC", text: "#0F172A" },
  { name: "Forest", primary: "#15803D", secondary: "#BBF7D0", background: "#F7FDF9", text: "#052E16" },
  { name: "Sunset", primary: "#EA580C", secondary: "#FED7AA", background: "#FFFBF5", text: "#431407" },
  { name: "Royal", primary: "#7C3AED", secondary: "#DDD6FE", background: "#FAF8FF", text: "#2E1065" },
  { name: "Mono", primary: "#111827", secondary: "#E5E7EB", background: "#FFFFFF", text: "#111827" },
  { name: "Midnight", primary: "#F472B6", secondary: "#312E81", background: "#0B1020", text: "#F1F5F9" },
  { name: "Emerald night", primary: "#34D399", secondary: "#064E3B", background: "#0B1512", text: "#ECFDF5" },
];

const COLOR_FIELDS: { key: keyof Palette & keyof Theme; label: string }[] = [
  { key: "primary", label: "Primary" },
  { key: "secondary", label: "Secondary" },
  { key: "background", label: "Background" },
  { key: "text", label: "Text" },
];

const RADIUS_LABEL: Record<(typeof RADIUS_KEYS)[number], string> = { none: "Square", sm: "S", md: "M", lg: "L", full: "Pill" };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Theme tab: palettes, individual colours, font and corner radius. Every change is one undoable set_theme. */
export function ThemePanel() {
  const theme = useEditorStore((s) => s.site.theme);
  const language = useEditorStore((s) => s.site.language ?? "en");
  const t = useT();
  const apply = (args: Partial<Theme>, label: string) => useEditorStore.getState().applyOperations([{ op: "set_theme", args }], label);
  const ratio = contrastRatio(theme.text, theme.background);

  return (
    <div className="flex flex-col gap-6 px-4 py-4">
      <section>
        <h3 className="mb-2.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("siteLanguage")}</h3>
        <div role="radiogroup" aria-label={t("siteLanguage")} className="grid grid-cols-2 gap-0.5 rounded-lg border bg-background/60 p-0.5">
          {(
            [
              { value: "en", label: "English" },
              { value: "ur", label: "اردو Urdu" },
            ] as const
          ).map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={language === o.value}
              onClick={() =>
                language !== o.value &&
                useEditorStore
                  .getState()
                  .applyOperations([{ op: "set_site_language", args: { language: o.value } }], `Site language: ${o.value === "ur" ? "Urdu" : "English"}`)
              }
              className={cn(
                "rounded-md px-2 py-1.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                language === o.value && "bg-secondary text-foreground shadow-sm",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {t("siteLanguageHint")}
        </p>
      </section>

      <section>
        <h3 className="mb-2.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("palettes")}</h3>
        <div className="grid grid-cols-2 gap-2">
          {PALETTES.map((p) => {
            const active = COLOR_FIELDS.every(({ key }) => same(theme[key], p[key]));
            return (
              <button
                key={p.name}
                type="button"
                aria-pressed={active}
                onClick={() => apply({ primary: p.primary, secondary: p.secondary, background: p.background, text: p.text }, `Theme: ${p.name} palette`)}
                className={cn(
                  "group flex items-center gap-2 rounded-lg border bg-card/50 p-2 text-start text-[12px] transition-colors hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active && "border-brand/60 bg-brand/5",
                )}
              >
                <span className="flex h-7 w-12 shrink-0 overflow-hidden rounded-md border" style={{ background: p.background }} aria-hidden>
                  <span className="m-auto flex gap-0.5">
                    <span className="size-2.5 rounded-full" style={{ background: p.primary }} />
                    <span className="size-2.5 rounded-full" style={{ background: p.secondary }} />
                    <span className="size-2.5 rounded-full" style={{ background: p.text }} />
                  </span>
                </span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {active && <Check className="size-3.5 text-brand" aria-hidden />}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="mb-2.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("colours")}</h3>
        <div className="grid grid-cols-2 gap-2">
          {COLOR_FIELDS.map(({ key, label }) => (
            <ColorField key={key} label={label} value={theme[key]} onCommit={(hex) => apply({ [key]: hex }, `Theme: ${label.toLowerCase()} ${hex}`)} />
          ))}
        </div>
        {ratio < 4.5 && (
          <p className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-600 dark:text-amber-300" role="status">
            <AlertTriangle className="mt-px size-3 shrink-0" aria-hidden />
            {t("lowContrast", { ratio: ratio.toFixed(1) })}
          </p>
        )}
      </section>

      <section>
        <h3 className="mb-2.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("font")}</h3>
        <div role="radiogroup" aria-label={t("font")} className="flex flex-col gap-1.5">
          {FONT_KEYS.map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={theme.font === f}
              onClick={() => apply({ font: f }, `Theme: ${FONT_LABEL[f]} font`)}
              className={cn(
                "flex items-center justify-between rounded-lg border bg-card/50 px-3 py-2 text-start transition-colors hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                theme.font === f && "border-brand/60 bg-brand/5",
              )}
            >
              <span style={{ fontFamily: FONT_STACK[f] }} className="text-[15px]">
                {FONT_LABEL[f]}
              </span>
              <span style={{ fontFamily: FONT_STACK[f] }} className="text-[13px] text-muted-foreground">
                Aa Bb 123
              </span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-2.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("corners")}</h3>
        <div role="radiogroup" aria-label="Corner radius" className="grid grid-cols-5 gap-1.5">
          {RADIUS_KEYS.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={theme.radius === r}
              aria-label={`${RADIUS_LABEL[r]} corners`}
              onClick={() => apply({ radius: r }, `Theme: ${RADIUS_LABEL[r].toLowerCase()} corners`)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-lg border bg-card/50 py-2 text-[10px] text-muted-foreground transition-colors hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                theme.radius === r && "border-brand/60 bg-brand/5 text-foreground",
              )}
            >
              <span
                aria-hidden
                className="h-4 w-6 border-2 border-current"
                style={{ borderRadius: { none: 0, sm: 3, md: 5, lg: 8, full: 999 }[r] }}
              />
              {RADIUS_LABEL[r]}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

/**
 * Native colour picker. The site is only edited when the picker is closed (the DOM "change" event),
 * so dragging through colours does not flood the undo history with steps.
 */
function ColorField({ label, value, onCommit }: { label: string; value: string; onCommit: (hex: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onChange = () => commit.current(el.value.toUpperCase());
    el.addEventListener("change", onChange);
    return () => el.removeEventListener("change", onChange);
  }, []);
  // Keep the uncontrolled input in sync when the theme changes from elsewhere (agent, undo, palettes).
  useEffect(() => {
    if (ref.current && !same(ref.current.value, value)) ref.current.value = normalize(value);
  }, [value]);

  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-lg border bg-card/50 p-2 text-[12px] transition-colors hover:border-foreground/20 focus-within:ring-2 focus-within:ring-ring">
      <input ref={ref} type="color" defaultValue={normalize(value)} aria-label={`${label} colour`} className="size-7 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0" />
      <span className="flex min-w-0 flex-col">
        <span>{label}</span>
        <span className="font-mono text-[10px] text-muted-foreground uppercase">{value}</span>
      </span>
    </label>
  );
}

/** <input type="color"> only accepts #rrggbb. */
function normalize(hex: string) {
  const h = hex.replace("#", "");
  return `#${h.length === 3 ? h.split("").map((c) => c + c).join("") : h}`.toLowerCase();
}
