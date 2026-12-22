import { BOOKING_TZ, todayIn } from "@/lib/booking";

/**
 * Visitor stats (Prompt 12.2). Pure helpers shared by the view beacon API (bot filter, referrer) and the Stats tab
 * (filling days, totals, top referrers, submissions per day). Days are calendar days in Pakistan time.
 */

/** Crawlers, link previews, monitors, headless browsers and scripts. An empty user agent counts as a bot too. */
const BOT_UA =
  /bot\b|bot\/|crawl|spider|slurp|mediapartners|bingpreview|facebookexternalhit|facebot|whatsapp\/|telegram|slack|discord|skype|linkedinbot|embedly|preview|headless|phantom|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|curl\/|wget\/|python|httpclient|okhttp|axios|node-fetch|undici|go-http|java\/|libwww|scrapy/i;

export function isBot(userAgent: string | null | undefined): boolean {
  const ua = (userAgent ?? "").trim();
  return ua.length < 10 || BOT_UA.test(ua);
}

const ALIASES: Record<string, string> = {
  "l.facebook.com": "facebook.com",
  "lm.facebook.com": "facebook.com",
  "m.facebook.com": "facebook.com",
  "l.instagram.com": "instagram.com",
  "t.co": "twitter.com",
  "x.com": "twitter.com",
  "l.wl.co": "whatsapp.com",
};

/**
 * Where a visit came from, as a short key: "google.com", "facebook.com", or "direct" (typed, bookmarked, apps that
 * hide the referrer, or a page of the same site). Only the domain is kept, never the full URL.
 */
export function referrerKey(referrer: string | null | undefined, ownHost: string): string {
  if (!referrer) return "direct";
  let host: string;
  try {
    const url = new URL(referrer);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "direct";
    host = url.hostname.toLowerCase();
  } catch {
    return "direct";
  }
  host = host.replace(/^www\./, "");
  if (host === ownHost.toLowerCase().replace(/^www\./, "")) return "direct";
  if (/^(www\.)?google\.[a-z.]+$/.test(host)) return "google.com";
  return (ALIASES[host] ?? host).slice(0, 100);
}

/** The last `n` days ending today (Karachi), oldest first. */
export function lastDays(now: number, n: number, tz = BOOKING_TZ): string[] {
  const [y, m, d] = todayIn(now, tz).split("-").map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1, d - (n - 1 - i))).toISOString().slice(0, 10));
}

export type DayRow = { day: string; views: number; unique_visitors: number; referrers: Record<string, number> | null };
export type DayPoint = { day: string; views: number; visitors: number; submissions: number };

/** One point per day (zeros for days without visits), with submissions per day merged in. */
export function buildSeries(rows: DayRow[], days: string[], submissionsByDay: Record<string, number> = {}): DayPoint[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return days.map((day) => ({
    day,
    views: byDay.get(day)?.views ?? 0,
    visitors: byDay.get(day)?.unique_visitors ?? 0,
    submissions: submissionsByDay[day] ?? 0,
  }));
}

export function totals(series: DayPoint[]) {
  return series.reduce((t, p) => ({ views: t.views + p.views, visitors: t.visitors + p.visitors, submissions: t.submissions + p.submissions }), { views: 0, visitors: 0, submissions: 0 });
}

/** Referrer counts summed over the days, biggest first; the rest folded into "other". */
export function topReferrers(rows: DayRow[], n = 5): { source: string; views: number }[] {
  const sum = new Map<string, number>();
  for (const r of rows) for (const [k, v] of Object.entries(r.referrers ?? {})) if (Number.isFinite(v)) sum.set(k, (sum.get(k) ?? 0) + v);
  const sorted = [...sum].map(([source, views]) => ({ source, views })).sort((a, b) => b.views - a.views || a.source.localeCompare(b.source));
  if (sorted.length <= n) return sorted;
  const rest = sorted.slice(n - 1).reduce((s, r) => s + r.views, 0);
  return [...sorted.slice(0, n - 1), { source: "other", views: rest }];
}

/** Submissions (by created_at) counted per Karachi calendar day. */
export function countByDay(timestamps: (string | number)[], tz = BOOKING_TZ): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of timestamps) {
    const ms = typeof t === "number" ? t : Date.parse(t);
    if (!Number.isFinite(ms)) continue;
    const day = todayIn(ms, tz);
    out[day] = (out[day] ?? 0) + 1;
  }
  return out;
}
