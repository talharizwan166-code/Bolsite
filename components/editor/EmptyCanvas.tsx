"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Cake, Dumbbell, GraduationCap, Mic, Palette, Scissors, UtensilsCrossed } from "lucide-react";
import { runCommand } from "@/lib/run-command";
import { useEditorStore } from "@/lib/store";

export const EXAMPLE_PROMPTS = [
  { label: "Bakery", icon: Cake, prompt: "Make a website for a home bakery in Lahore called Sugar & Crumb, with a soft pink theme" },
  { label: "Salon", icon: Scissors, prompt: "Make a website for a ladies beauty salon in Karachi with an elegant rose gold look" },
  { label: "Tutor", icon: GraduationCap, prompt: "Make a website for a maths and physics tutor offering O and A level classes" },
  { label: "Restaurant", icon: UtensilsCrossed, prompt: "Make a website for a desi BBQ restaurant with a dark, warm theme and a full menu" },
  { label: "Portfolio", icon: Palette, prompt: "Make a portfolio website for a freelance graphic designer with a bold minimal style" },
  { label: "Gym", icon: Dumbbell, prompt: "Make a website for a modern gym with membership plans and an energetic dark theme" },
] as const;

/**
 * Shown in the preview when the site has no sections (a new project): a big mic, a prompt and six example chips.
 * Clicking a chip sends its prompt to the agent, exactly like saying it.
 */
export function EmptyCanvas() {
  const thinking = useEditorStore((s) => s.thinking);
  const reduceMotion = useReducedMotion();

  return (
    <div className="grid min-h-full place-items-center bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--brand)_14%,transparent),transparent_60%)] px-6 py-16 text-zinc-900" data-testid="empty-canvas">
      <div className="flex max-w-xl flex-col items-center text-center">
        <div className="relative mb-8">
          {!reduceMotion && (
            <motion.span
              aria-hidden
              className="absolute inset-0 rounded-full bg-violet-500/25"
              animate={{ scale: [1, 1.5], opacity: [0.5, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
            />
          )}
          <span className="relative grid size-24 place-items-center rounded-full bg-violet-600 text-white shadow-[0_20px_50px_-12px_rgba(124,58,237,0.7)]">
            <Mic className="size-10" aria-hidden />
          </span>
        </div>
        <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Describe your website…</h2>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-pretty text-zinc-500">
          Hold the mic (or Space) and say what you need, in English or Urdu. Or start from an example:
        </p>
        <div className="mt-8 grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3" role="group" aria-label="Example websites">
          {EXAMPLE_PROMPTS.map(({ label, icon: Icon, prompt }) => (
            <button
              key={label}
              type="button"
              disabled={thinking}
              title={prompt}
              onClick={() => void runCommand(prompt)}
              className="group flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-left text-sm font-medium text-zinc-800 shadow-sm transition-[transform,box-shadow,border-color] hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:outline-none disabled:opacity-60"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-50 text-violet-600 transition-colors group-hover:bg-violet-100">
                <Icon className="size-4" aria-hidden />
              </span>
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
