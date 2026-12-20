"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Mic } from "lucide-react";
import { useEffect, useState } from "react";
import { SiteRenderer } from "@/components/renderer/SiteRenderer";
import { cn } from "@/lib/utils";
import { DEMO_START, DEMO_STEPS } from "./demo-script";

type Phase = "idle" | "listening" | "thinking" | "applied";

const TYPE_MS = 38;
const SCALE = 0.62;

/**
 * Auto-playing, looping demo: a mini editor where commands are "spoken" (typed out with a pulsing mic) and the
 * real SiteRenderer applies each result with its live animations. No video file. Reduced motion shows the final site.
 */
export function DemoPlayer() {
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(-1); // -1 = empty site
  const [phase, setPhase] = useState<Phase>("idle");
  const [typed, setTyped] = useState("");
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const wait = (ms: number) => new Promise<void>((r) => timers.push(setTimeout(r, ms)));

    (async () => {
      await wait(900);
      for (let i = 0; i < DEMO_STEPS.length && !cancelled; i++) {
        const { command, holdMs } = DEMO_STEPS[i];
        setPhase("listening");
        for (let n = 1; n <= command.length && !cancelled; n++) {
          setTyped(command.slice(0, n));
          await wait(TYPE_MS);
        }
        await wait(350);
        setPhase("thinking");
        await wait(700);
        if (cancelled) return;
        setStep(i);
        setPhase("applied");
        await wait(holdMs);
        setTyped("");
        setPhase("idle");
        await wait(300);
      }
      await wait(600);
      if (!cancelled) {
        setStep(-1);
        setCycle((c) => c + 1);
      }
    })();

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [reduceMotion, cycle]);

  const shownStep = reduceMotion ? DEMO_STEPS.length - 1 : step;
  const site = shownStep < 0 ? DEMO_START : DEMO_STEPS[shownStep].site;
  const current = DEMO_STEPS[Math.max(0, Math.min(DEMO_STEPS.length - 1, reduceMotion ? DEMO_STEPS.length - 1 : phase === "applied" ? step : step + 1))];

  return (
    <div
      className="relative overflow-hidden rounded-2xl border bg-sidebar shadow-[0_40px_120px_-40px_rgba(124,58,237,0.45)]"
      role="img"
      aria-label="Demo: saying “make a website for a bakery with a pink theme” builds a bakery site, then voice commands in English and Urdu make the heading bigger, turn it blue and change the heading text."
    >
      <div className="flex h-9 items-center gap-1.5 border-b px-3" aria-hidden>
        <span className="size-2.5 rounded-full bg-[#ff5f57]/90" />
        <span className="size-2.5 rounded-full bg-[#febc2e]/90" />
        <span className="size-2.5 rounded-full bg-[#28c840]/90" />
        <span className="mx-auto rounded-md bg-background/70 px-3 py-0.5 text-[11px] text-muted-foreground">bolsite.app/editor</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr]" aria-hidden>
        {/* Mini voice panel */}
        <div className="flex flex-col justify-between gap-4 border-b p-4 sm:border-r sm:border-b-0">
          <div className="min-h-[88px]">
            <p className="mb-2 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">You say</p>
            <p className={cn("text-[13px] leading-snug", phase === "idle" ? "text-muted-foreground/50" : "text-foreground")}>
              {reduceMotion ? current.command : typed || (phase === "idle" ? "Hold to talk…" : "")}
              {phase === "listening" && <span className="typed-caret" />}
            </p>
            {(phase !== "idle" || reduceMotion) && (
              <span className="mt-2 inline-block rounded-full border px-1.5 py-px text-[9px] font-semibold text-muted-foreground">{current.lang === "UR" ? "Roman Urdu" : "English"}</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="relative grid size-11 place-items-center rounded-full bg-brand-fill text-brand-foreground">
              {phase === "listening" && !reduceMotion && (
                <motion.span
                  className="absolute inset-0 rounded-full bg-brand/50"
                  animate={{ scale: [1, 1.7], opacity: [0.6, 0] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: "easeOut" }}
                />
              )}
              <Mic className="relative size-5" />
            </span>
            <AnimatePresence mode="wait">
              <motion.span
                key={phase}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className={cn("inline-flex items-center gap-1 text-[11px]", phase === "applied" ? "text-emerald-600 dark:text-emerald-300" : "text-muted-foreground")}
              >
                {phase === "listening" && "Listening…"}
                {phase === "thinking" && "Thinking…"}
                {phase === "applied" && (
                  <>
                    <Check className="size-3" /> Applied
                  </>
                )}
                {phase === "idle" && "Ready"}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>
        {/* Live preview: the real renderer, laid out at desktop width and scaled down */}
        <div className="relative h-[300px] overflow-hidden bg-white sm:h-[380px]">
          <div style={{ width: `${100 / SCALE}%`, transform: `scale(${SCALE})`, transformOrigin: "top left" }}>
            {site.sections.length ? (
              <SiteRenderer site={site} animated={!reduceMotion} />
            ) : (
              <div className="grid h-[600px] place-items-center text-2xl font-semibold text-zinc-500">Describe your website…</div>
            )}
          </div>
          {phase === "thinking" && <div className="agent-shimmer pointer-events-none absolute inset-0" />}
        </div>
      </div>
    </div>
  );
}
