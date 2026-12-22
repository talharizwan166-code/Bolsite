"use client";

import { useId, useState, type PointerEvent } from "react";
import type { DayPoint } from "@/lib/stats";
import { cn } from "@/lib/utils";

/**
 * Small, dependency-free SVG charts for the Stats tab. Colours are the validated reference palette slots
 * (light / dark steps set as CSS variables on .stats-viz): 1 = blue (views), 2 = orange (visitors), 3 = aqua
 * (messages, its own chart). Text never uses series colours; values are also in the table view.
 */
export const VIZ_VARS =
  "stats-viz [--series-1:#257de0] [--series-2:#f47230] [--series-3:#00b894] dark:[--series-1:#338ced] dark:[--series-2:#e76624] dark:[--series-3:#00a888]";

const W = 320;
const H = 132;
const PAD = { top: 10, right: 8, bottom: 20, left: 28 };

/** A round axis maximum: 1, 2, 4, 6 or 10 × 10ⁿ at or above `max` (at least 4), so the middle tick is a whole number. */
export function niceMax(max: number): number {
  const m = Math.max(4, max);
  const p = 10 ** Math.floor(Math.log10(m));
  return [1, 2, 4, 6, 10].map((f) => f * p).find((v) => v >= m)!;
}

type Series = { key: "views" | "visitors" | "submissions"; label: string; color: string };

export function shortDay(day: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** Lines over days with a crosshair + tooltip on hover (or keyboard: focus, then ←/→). */
export function LineChart({ data, series, label, locale }: { data: DayPoint[]; series: Series[]; label: string; locale: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();
  const top = niceMax(Math.max(0, ...data.flatMap((d) => series.map((s) => d[s.key]))));
  const x = (i: number) => PAD.left + (data.length <= 1 ? 0 : (i * (W - PAD.left - PAD.right)) / (data.length - 1));
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);
  const path = (key: Series["key"]) => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(" ");
  const ticks = [0, top / 2, top];
  const labelIdx = data.length ? [0, Math.floor((data.length - 1) / 2), data.length - 1] : [];

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };
  const point = hover !== null ? data[hover] : null;

  return (
    <figure className="relative" aria-labelledby={titleId}>
      <figcaption id={titleId} className="sr-only">
        {label}
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none overflow-visible outline-none focus-visible:ring-2 focus-visible:ring-ring"
        role="img"
        aria-label={label}
        tabIndex={0}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? -1) + 1));
          if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? data.length) - 1));
        }}
        onBlur={() => setHover(null)}
        data-testid="stats-line-chart"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-border" strokeWidth={1} strokeDasharray={t === 0 ? undefined : "2 3"} />
            <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[9px] tabular-nums">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {labelIdx.map((i) => (
          <text key={i} x={x(i)} y={H - 4} textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} className="fill-muted-foreground text-[9px]">
            {shortDay(data[i].day, locale)}
          </text>
        ))}
        {series.map((s) => (
          <path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {point && hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} className="stroke-muted-foreground/50" strokeWidth={1} />
            {series.map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(point[s.key])} r={4} fill={s.color} className="stroke-popover" strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      {point && hover !== null && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 rounded-md border bg-popover px-2 py-1.5 text-[11px] shadow-md"
          style={{ [x(hover) > W / 2 ? "right" : "left"]: `${x(hover) > W / 2 ? 100 - (x(hover) / W) * 100 + 3 : (x(hover) / W) * 100 + 3}%` }}
        >
          <p className="font-medium">{shortDay(point.day, locale)}</p>
          {series.map((s) => (
            <p key={s.key} className="flex items-center gap-1.5 tabular-nums">
              <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden />
              {s.label}: <span className="font-semibold">{point[s.key]}</span>
            </p>
          ))}
        </div>
      )}
    </figure>
  );
}

/** One bar per day (single series, so no legend); hover shows the value. */
export function BarChart({ data, k, label, locale, color }: { data: DayPoint[]; k: "submissions"; label: string; locale: string; color: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const top = niceMax(Math.max(0, ...data.map((d) => d[k])));
  const h = 84;
  const inner = W - PAD.left - PAD.right;
  const slot = inner / Math.max(1, data.length);
  const bw = Math.max(2, Math.min(18, slot - 2)); // 2px gap between bars
  const y = (v: number) => 6 + (1 - v / top) * (h - 6 - 18);
  const base = y(0);
  const point = hover !== null ? data[hover] : null;

  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${h}`} className="h-auto w-full overflow-visible" role="img" aria-label={label} onPointerLeave={() => setHover(null)} data-testid="stats-bar-chart">
        <line x1={PAD.left} x2={W - PAD.right} y1={base} y2={base} className="stroke-border" strokeWidth={1} />
        <text x={PAD.left - 6} y={y(top)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[9px] tabular-nums">
          {top}
        </text>
        {data.map((d, i) => {
          const cx = PAD.left + slot * i + slot / 2;
          const top = y(d[k]);
          const height = base - top;
          return (
            <g key={d.day} onPointerEnter={() => setHover(i)}>
              {/* Hit target: the whole column, wider than the bar. */}
              <rect x={PAD.left + slot * i} y={0} width={slot} height={h - 16} fill="transparent" />
              {d[k] > 0 && (
                <path
                  d={`M${cx - bw / 2},${base} V${top + Math.min(4, height)} Q${cx - bw / 2},${top} ${cx - bw / 2 + Math.min(4, bw / 2)},${top} H${cx + bw / 2 - Math.min(4, bw / 2)} Q${cx + bw / 2},${top} ${cx + bw / 2},${top + Math.min(4, height)} V${base} Z`}
                  fill={color}
                  className={cn(hover !== null && hover !== i && "opacity-60")}
                />
              )}
            </g>
          );
        })}
        {[0, data.length - 1].map((i) =>
          data[i] ? (
            <text key={i} x={PAD.left + slot * i + slot / 2} y={h - 4} textAnchor="middle" className="fill-muted-foreground text-[9px]">
              {shortDay(data[i].day, locale)}
            </text>
          ) : null,
        )}
      </svg>
      {point && (
        <div role="status" className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 rounded-md border bg-popover px-2 py-1 text-[11px] shadow-md">
          {shortDay(point.day, locale)}: <span className="font-semibold tabular-nums">{point[k]}</span>
        </div>
      )}
    </figure>
  );
}
