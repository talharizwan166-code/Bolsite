import { cn } from "@/lib/utils";

/** BolSite logo: a speech-wave inside a rounded square. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span className="relative grid size-7 place-items-center rounded-lg bg-brand-fill text-brand-foreground shadow-[0_0_0_1px_rgba(255,255,255,0.12)_inset,0_6px_16px_-6px_var(--brand)]">
        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <path d="M4 8.5v3M7.5 6v8M11 4v12M14.5 7v6M18 9v2" />
        </svg>
      </span>
      <span className="text-[15px]">
        Bol<span className="text-muted-foreground">Site</span>
      </span>
    </span>
  );
}
