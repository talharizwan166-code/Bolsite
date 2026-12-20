"use client";

import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { useSettings } from "@/lib/settings";
import type { VoiceEngine, VoiceLanguage } from "@/lib/voice/audio";
import { averageLatency, usePipeline, type PipelineSource } from "@/lib/voice/pipeline";
import { cn } from "@/lib/utils";
import { useT, type UIKey } from "@/lib/i18n";

const ENGINES: { value: VoiceEngine; label: UIKey; hint: UIKey }[] = [
  { value: "browser", label: "engineBrowser", hint: "engineBrowserHint" },
  { value: "whisper", label: "engineWhisper", hint: "engineWhisperHint" },
];

const LANGUAGES: { value: VoiceLanguage; label: UIKey }[] = [
  { value: "en", label: "langEnglish" },
  { value: "ur", label: "langUrdu" },
  { value: "auto", label: "langAuto" },
];

const AVERAGES: { source: PipelineSource; label: string | UIKey }[] = [
  { source: "browser", label: "Browser" },
  { source: "whisper", label: "Whisper" },
  { source: "typed", label: "sourceTyped" },
];

/** Segmented radio group used for each setting. */
function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg border bg-background/60 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md px-2 py-1.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            value === o.value && "bg-secondary text-foreground shadow-sm",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Voice engine + language picker, plus the average latency of the last 5 commands per input method. */
export function VoiceSettings() {
  const { voiceEngine, voiceLanguage, setVoiceEngine, setVoiceLanguage } = useSettings();
  const runs = usePipeline((s) => s.runs);
  const t = useT();
  const engineHint = ENGINES.find((e) => e.value === voiceEngine)?.hint;
  const engines = ENGINES.map((e) => ({ ...e, label: t(e.label) }));
  const languages = LANGUAGES.map((l) => ({ ...l, label: t(l.label) }));

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon-xs" aria-label={t("voiceSettings")}>
            <Settings2 />
          </Button>
        }
      />
      <PopoverContent align="end" className="flex flex-col gap-4">
        <PopoverTitle>{t("voiceSettings")}</PopoverTitle>
        <div className="flex flex-col gap-1.5">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("voiceEngine")}</p>
          <Segmented label={t("voiceEngine")} value={voiceEngine} options={engines} onChange={setVoiceEngine} />
          <p className="text-[11px] text-muted-foreground">{engineHint && t(engineHint)}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("language")}</p>
          <Segmented label={t("language")} value={voiceLanguage} options={languages} onChange={setVoiceLanguage} />
          {voiceLanguage === "auto" && voiceEngine === "browser" && (
            <p className="text-[11px] text-amber-600 dark:text-amber-300/90">{t("autoBrowserNote")}</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5 border-t pt-3">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("avgLatency")}</p>
          <dl className="grid grid-cols-3 gap-2 text-center" data-testid="latency-averages">
            {AVERAGES.map(({ source, label }) => {
              const avg = averageLatency(runs, source);
              return (
                <div key={source} className="rounded-md bg-muted/50 px-2 py-1.5">
                  <dt className="text-[10px] text-muted-foreground">{label === "sourceTyped" ? t("sourceTyped") : label}</dt>
                  <dd className="text-[13px] font-medium tabular-nums">{avg === null ? "–" : `${(avg / 1000).toFixed(2)} s`}</dd>
                </div>
              );
            })}
          </dl>
          <p className="text-[10px] text-muted-foreground/70">{t("avgLatencyNote")}</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
