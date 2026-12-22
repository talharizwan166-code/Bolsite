import { ArrowRight, Download, FileCode2, Languages, Mic, MonitorSmartphone, Smartphone, Sparkles, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/editor/BrandMark";
import { LazyDemo } from "./LazyDemo";

const PORTFOLIO = "https://talharizwan.dev/";

export function LandingNav() {
  return (
    <header className="sticky top-0 z-30 border-b border-transparent bg-background/70 backdrop-blur-lg supports-[backdrop-filter]:bg-background/60">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5" aria-label="Main">
        <Link href="/" aria-label="BolSite home">
          <BrandMark />
        </Link>
        <div className="flex items-center gap-1 text-sm sm:gap-2">
          <a href="#how" className="hidden rounded-md px-3 py-2 text-muted-foreground hover:text-foreground sm:block">
            How it works
          </a>
          <a href="#faq" className="hidden rounded-md px-3 py-2 text-muted-foreground hover:text-foreground sm:block">
            FAQ
          </a>
          <Link href="/editor" className="rounded-lg bg-foreground px-3.5 py-2 font-medium text-background transition-opacity hover:opacity-90">
            Open editor
          </Link>
        </div>
      </nav>
    </header>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 h-[560px] bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--brand)_28%,transparent),transparent_65%)]"
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pt-16 pb-20 lg:grid-cols-[1fr_1.15fr] lg:gap-10 lg:pt-24 lg:pb-28">
        <div>
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border bg-card/60 px-3 py-1 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-emerald-500" /> Free · English and Urdu · No code
          </p>
          <h1 className="text-5xl leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-6xl lg:text-7xl">
            Speak. Your website appears.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-pretty text-muted-foreground">
            Describe your business out loud and watch BolSite build it live, then keep shaping it with your voice.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              href="/editor"
              className="group inline-flex items-center gap-2 rounded-xl bg-brand-fill px-5 py-3 text-[15px] font-semibold text-brand-foreground shadow-[0_12px_32px_-10px] shadow-brand/70 transition-transform hover:-translate-y-0.5"
            >
              Try it free <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
            <a href="#how" className="rounded-xl px-4 py-3 text-[15px] font-medium text-muted-foreground hover:text-foreground">
              See how it works
            </a>
          </div>
        </div>
        <LazyDemo />
      </div>
    </section>
  );
}

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Mic, title: "Say what you need", text: "“Make a website for my bakery with a pink theme.” In English, Urdu or Roman Urdu." },
  { icon: Sparkles, title: "Watch it build", text: "Sections appear one by one in a live preview. Keep talking: “make the logo bigger”." },
  { icon: Download, title: "Take it with you", text: "Export a single HTML file that opens anywhere, or keep refining it tomorrow." },
];

export function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-20 border-t bg-sidebar/40">
      <div className="mx-auto max-w-6xl px-5 py-20 lg:py-28">
        <SectionHeading eyebrow="How it works" title="From a sentence to a site in seconds" />
        <ol className="mt-14 grid gap-5 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative rounded-2xl border bg-card/60 p-7">
              <span className="absolute top-6 right-6 font-mono text-xs text-muted-foreground" aria-hidden>0{i + 1}</span>
              <span className="mb-6 grid size-11 place-items-center rounded-xl bg-brand/12 text-brand">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const FEATURES: { icon: LucideIcon; title: string; text: string; wide?: boolean }[] = [
  {
    icon: Languages,
    title: "Voice in English and Urdu",
    text: "Talk the way you talk. “Heading ko bara karo” works as well as “make the heading bigger”, and Urdu sites are laid out right to left.",
    wide: true,
  },
  { icon: MonitorSmartphone, title: "Live preview", text: "Every change animates into place the moment it is made." },
  { icon: Undo2, title: "Undo anything", text: "Every command is a step on a timeline. Say “undo” or jump back to any point." },
  { icon: FileCode2, title: "Export HTML", text: "One clean, fast HTML file. No lock-in, no account needed." },
  { icon: Smartphone, title: "Mobile-ready", text: "Sites look great on every screen, and the editor works on your phone too.", wide: true },
];

export function Features() {
  return (
    <section className="border-t">
      <div className="mx-auto max-w-6xl px-5 py-20 lg:py-28">
        <SectionHeading eyebrow="Features" title="Everything you need, nothing to learn" />
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text, wide }) => (
            <div key={title} className={`rounded-2xl border bg-card/60 p-7 ${wide ? "md:col-span-2" : ""}`}>
              <Icon className="mb-5 size-6 text-brand" aria-hidden />
              <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 max-w-xl leading-relaxed text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const FAQ: { q: string; a: string }[] = [
  { q: "Is BolSite free?", a: "Yes. It runs on free services, and there is no sign-up to try it." },
  { q: "Do I need to know how to code?", a: "No. You describe what you want in plain words, by voice or by typing, and BolSite does the rest." },
  {
    q: "Does it really understand Urdu?",
    a: "Yes: Urdu script, Roman Urdu and mixed sentences. Choose the Whisper voice engine for the most accurate Urdu recognition.",
  },
  {
    q: "Which browsers support voice?",
    a: "Chrome and Edge have instant built-in speech recognition. In other browsers BolSite records your voice and transcribes it on the server instead.",
  },
  { q: "Can I use my site somewhere else?", a: "Yes. Export it as a single HTML file and host it anywhere, or open it straight from your computer." },
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t bg-sidebar/40">
      <div className="mx-auto max-w-3xl px-5 py-20 lg:py-28">
        <SectionHeading eyebrow="FAQ" title="Questions, answered" />
        <div className="mt-12 divide-y rounded-2xl border bg-card/60">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <span className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>
                  +
                </span>
              </summary>
              <p className="mt-3 leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
        <div className="mt-14 text-center">
          <Link
            href="/editor"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-fill px-5 py-3 font-semibold text-brand-foreground shadow-[0_12px_32px_-10px] shadow-brand/70 transition-transform hover:-translate-y-0.5"
          >
            Build your site now <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-10 text-sm text-muted-foreground sm:flex-row">
        <BrandMark />
        <p>
          Designed and built by{" "}
          <a href={PORTFOLIO} className="font-medium text-foreground underline-offset-4 hover:underline" target="_blank" rel="noopener">
            Talha Rizwan
          </a>{" "}
          · <a href={PORTFOLIO} className="underline-offset-4 hover:underline" target="_blank" rel="noopener">talharizwan.dev</a> ·{" "}
          <Link href="/privacy" className="underline-offset-4 hover:underline">
            Privacy
          </Link>
        </p>
      </div>
    </footer>
  );
}

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="text-center">
      <p className="mb-3 text-sm font-medium text-brand">{eyebrow}</p>
      <h2 className="text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">{title}</h2>
    </div>
  );
}
