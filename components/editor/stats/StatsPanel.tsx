"use client";

import { BarChart3 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/lib/auth/use-auth";
import { useT } from "@/lib/i18n";
import { isCloudId } from "@/lib/project-schema";
import { useSettings } from "@/lib/settings";
import { buildSeries, countByDay, lastDays, topReferrers, totals, type DayRow } from "@/lib/stats";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { useProjectStore } from "@/lib/use-project-sync";
import { cn } from "@/lib/utils";
import { BarChart, LineChart, VIZ_VARS, shortDay } from "./StatsCharts";

type Range = 7 | 30;
type Loaded = { key: string; rows: DayRow[]; submissions: string[] } | { key: string; failed: true };

/**
 * The editor's Stats tab: views and visitors of the PUBLISHED site for the last 7 / 30 days, where visitors come
 * from, and messages/orders/bookings per day. Reads through the owner's session (RLS: own projects only).
 */
export function StatsPanel() {
  const t = useT();
  const ui = useSettings((s) => s.uiLanguage);
  const locale = ui === "ur" ? "ur-PK" : "en-GB";
  const signedIn = useAuthStore((s) => s.status === "signed-in");
  const project = useProjectStore((s) => s.project);
  const [range, setRange] = useState<Range>(7);
  // Results per project + range, so switching between 7 and 30 days is instant after the first load.
  const [cache, setCache] = useState<Record<string, Loaded>>({});
  // Today is fixed while the panel is open; a new day shows after switching tabs.
  const [today] = useState(() => Date.now());
  const days = useMemo(() => lastDays(today, range), [today, range]);

  const cloudId = project && isCloudId(project.id) ? project.id : null;
  const published = Boolean(project?.publish?.published);
  const key = `${cloudId}:${range}`;

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!signedIn || !cloudId || !published || !supabase || cache[key]) return;
    let alive = true;
    const since = days[0];
    Promise.all([
      supabase.from("page_views").select("day, views, unique_visitors, referrers").eq("project_id", cloudId).gte("day", since),
      // A day before `since` in UTC, then counted per Karachi day (UTC+5) and trimmed by buildSeries.
      supabase.from("submissions").select("created_at").eq("project_id", cloudId).gte("created_at", new Date(Date.parse(`${since}T00:00:00Z`) - 86_400_000).toISOString()),
    ]).then(
      ([views, subs]) => {
        if (!alive) return;
        if (views.error || subs.error) return setCache((c) => ({ ...c, [key]: { key, failed: true } }));
        setCache((c) => ({ ...c, [key]: { key, rows: (views.data ?? []) as DayRow[], submissions: ((subs.data ?? []) as { created_at: string }[]).map((r) => r.created_at) } }));
      },
      () => alive && setCache((c) => ({ ...c, [key]: { key, failed: true } })),
    );
    return () => {
      alive = false;
    };
  }, [signedIn, cloudId, published, days, key, cache]);

  if (!signedIn || !cloudId) return <Note>{t("statsSignIn")}</Note>;
  if (!published) return <Note>{t("statsPublish")}</Note>;
  const current = cache[key] ?? null;
  if (current && "failed" in current) return <Note>{t("statsLoadFailed")}</Note>;

  const series = current ? buildSeries(current.rows, days, countByDay(current.submissions)) : null;
  const sum = series ? totals(series) : null;
  const refs = current ? topReferrers(current.rows, 5) : [];
  const maxRef = Math.max(1, ...refs.map((r) => r.views));

  return (
    <div className={cn("flex flex-col gap-5 p-4", VIZ_VARS)} data-testid="stats-panel">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-medium">
          <BarChart3 className="size-4 text-muted-foreground" aria-hidden /> {t("tabStats")}
        </h2>
        <div role="radiogroup" aria-label={t("statsRange")} className="flex rounded-lg border bg-background/60 p-0.5">
          {([7, 30] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={range === r}
              onClick={() => setRange(r)}
              className={cn("rounded-md px-2.5 py-1 text-[12px] text-muted-foreground", range === r && "bg-secondary text-foreground shadow-sm")}
            >
              {t(r === 7 ? "last7" : "last30")}
            </button>
          ))}
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2" aria-busy={!series}>
        {([
          ["views", sum?.views],
          ["visitors", sum?.visitors],
          ["submissionsShort", sum?.submissions],
        ] as const).map(([label, value]) => (
          <div key={label} className="rounded-lg border bg-card px-3 py-2">
            <dt className="text-[11px] text-muted-foreground">{t(label)}</dt>
            <dd className="text-xl font-semibold tabular-nums" data-testid={`stat-${label}`}>
              {value ?? "–"}
            </dd>
          </div>
        ))}
      </dl>

      {series && sum && sum.views === 0 && sum.submissions === 0 && <p className="text-xs text-muted-foreground">{t("statsEmpty")}</p>}

      {series && (
        <>
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-medium text-muted-foreground">{t("viewsAndVisitors")}</h3>
              <ul className="flex gap-3 text-[11px]" aria-label="Legend">
                <li className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3 rounded-full bg-[var(--series-1)]" aria-hidden /> {t("views")}
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3 rounded-full bg-[var(--series-2)]" aria-hidden /> {t("visitors")}
                </li>
              </ul>
            </div>
            <LineChart
              data={series}
              locale={locale}
              label={t("viewsAndVisitors")}
              series={[
                { key: "views", label: t("views"), color: "var(--series-1)" },
                { key: "visitors", label: t("visitors"), color: "var(--series-2)" },
              ]}
            />
          </section>

          <section>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{t("submissionsPerDay")}</h3>
            <BarChart data={series} k="submissions" label={t("submissionsPerDay")} locale={locale} color="var(--series-3)" />
          </section>

          {refs.length > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-medium text-muted-foreground">{t("topReferrers")}</h3>
              <ul className="grid gap-1.5" data-testid="stats-referrers">
                {refs.map((r) => (
                  <li key={r.source} className="grid grid-cols-[1fr_auto] items-center gap-x-3 text-[12px]">
                    <span className="truncate" dir="ltr">
                      {r.source === "direct" ? t("direct") : r.source === "other" ? t("other") : r.source}
                    </span>
                    <span className="tabular-nums text-muted-foreground">{r.views}</span>
                    <span className="col-span-2 h-1.5 rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-[var(--series-1)]" style={{ width: `${(r.views / maxRef) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <details className="text-[12px]">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">{t("showTable")}</summary>
            <table className="mt-2 w-full tabular-nums" data-testid="stats-table">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 text-start font-normal">{t("day")}</th>
                  <th className="py-1 text-end font-normal">{t("views")}</th>
                  <th className="py-1 text-end font-normal">{t("visitors")}</th>
                  <th className="py-1 text-end font-normal">{t("submissionsShort")}</th>
                </tr>
              </thead>
              <tbody>
                {[...series].reverse().map((p) => (
                  <tr key={p.day} className="border-t">
                    <td className="py-1">{shortDay(p.day, locale)}</td>
                    <td className="py-1 text-end">{p.views}</td>
                    <td className="py-1 text-end">{p.visitors}</td>
                    <td className="py-1 text-end">{p.submissions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
      <p className="text-[11px] text-muted-foreground">{t("statsPrivacy")}</p>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="p-6 text-center text-sm text-muted-foreground" data-testid="stats-note">
      {children}
    </p>
  );
}
