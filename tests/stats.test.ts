import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildSeries, countByDay, isBot, lastDays, referrerKey, topReferrers, totals, type DayRow } from "@/lib/stats";
import { niceMax } from "@/components/editor/stats/StatsCharts";

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ getSupabaseAdmin: () => h.db, supabaseAdminConfigured: () => true }));
const { recordView, visitorHash } = await import("@/lib/server/page-views");
const route = await import("@/app/api/public/sites/[slug]/view/route");

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

describe("bot filtering", () => {
  it("lets real browsers through", () => {
    for (const ua of [CHROME, ANDROID, IPHONE]) expect(isBot(ua)).toBe(false);
  });
  it("drops crawlers, link previews, monitors, headless browsers and scripts", () => {
    for (const ua of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      "WhatsApp/2.23.20.0 A",
      "TelegramBot (like TwitterBot)",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse",
      "UptimeRobot/2.0",
      "curl/8.4.0",
      "python-requests/2.31",
      "node-fetch/1.0",
      "",
      "x",
    ]) {
      expect(isBot(ua), ua).toBe(true);
    }
  });
});

describe("referrers (domain only)", () => {
  it("keeps the domain, folds Google and Facebook variants, and treats own site / empty as direct", () => {
    expect(referrerKey("https://www.google.com.pk/search?q=bakery+lahore", "bolsite.app")).toBe("google.com");
    expect(referrerKey("https://l.facebook.com/l.php?u=xyz", "bolsite.app")).toBe("facebook.com");
    expect(referrerKey("https://www.instagram.com/p/abc/", "bolsite.app")).toBe("instagram.com");
    expect(referrerKey("https://bolsite.app/s/other-page", "bolsite.app")).toBe("direct");
    expect(referrerKey("", "bolsite.app")).toBe("direct");
    expect(referrerKey("android-app://com.google.android.gm/", "bolsite.app")).toBe("direct");
    expect(referrerKey("not a url", "bolsite.app")).toBe("direct");
  });
});

describe("aggregation", () => {
  const rows: DayRow[] = [
    { day: "2026-12-20", views: 10, unique_visitors: 6, referrers: { direct: 4, "google.com": 5, "facebook.com": 1 } },
    { day: "2026-12-22", views: 4, unique_visitors: 3, referrers: { direct: 2, "instagram.com": 2 } },
  ];

  it("last N days end today in Karachi", () => {
    expect(lastDays(Date.UTC(2026, 11, 22, 20, 0), 3)).toEqual(["2026-12-21", "2026-12-22", "2026-12-23"]); // 01:00 on the 23rd PKT
    expect(lastDays(Date.UTC(2026, 11, 22, 12, 0), 7)).toHaveLength(7);
  });

  it("fills missing days with zeros and merges submissions per day", () => {
    const days = ["2026-12-20", "2026-12-21", "2026-12-22"];
    const series = buildSeries(rows, days, { "2026-12-21": 2 });
    expect(series).toEqual([
      { day: "2026-12-20", views: 10, visitors: 6, submissions: 0 },
      { day: "2026-12-21", views: 0, visitors: 0, submissions: 2 },
      { day: "2026-12-22", views: 4, visitors: 3, submissions: 0 },
    ]);
    expect(totals(series)).toEqual({ views: 14, visitors: 9, submissions: 2 });
  });

  it("top referrers summed over days, biggest first, the rest folded into other", () => {
    expect(topReferrers(rows, 5)).toEqual([
      { source: "direct", views: 6 },
      { source: "google.com", views: 5 },
      { source: "instagram.com", views: 2 },
      { source: "facebook.com", views: 1 },
    ]);
    expect(topReferrers(rows, 2)).toEqual([
      { source: "direct", views: 6 },
      { source: "other", views: 8 },
    ]);
  });

  it("submissions per Karachi day (19:30 UTC is the next day in Karachi)", () => {
    expect(countByDay(["2026-12-21T10:00:00Z", "2026-12-21T19:30:00Z", "2026-12-21T18:59:00Z", "junk"])).toEqual({ "2026-12-21": 2, "2026-12-22": 1 });
  });

  it("chart axis uses round numbers", () => {
    expect([0, 3, 7, 12, 48, 130].map(niceMax)).toEqual([4, 4, 10, 20, 60, 200]);
    for (const top of [0, 3, 7, 12, 48, 130, 999].map(niceMax)) expect(Number.isInteger(top / 2)).toBe(true);
  });
});

describe("recording a view", () => {
  const PROJECT = "11111111-1111-4111-8111-111111111111";
  let calls: { rpc: unknown[]; deletes: number };
  const makeDb = (published = true) => {
    calls = { rpc: [], deletes: 0 };
    const builder = {
      select: () => builder,
      eq: (col: string, v: unknown) => (col === "published" && v === true && !published ? { ...builder, maybeSingle: async () => ({ data: null, error: null }) } : builder),
      maybeSingle: async () => ({ data: { id: PROJECT }, error: null }),
      delete: () => ({ lt: async () => (calls.deletes++, { error: null }) }),
    };
    return { from: () => builder, rpc: async (...args: unknown[]) => (calls.rpc.push(args), { error: null }) };
  };

  beforeEach(() => {
    h.db = makeDb();
  });

  it("counts a real visit with a hashed, daily-rotating visitor key (never the IP)", async () => {
    const now = Date.UTC(2026, 11, 22, 8, 0);
    expect(await recordView(makeDb() as never, { slug: "sugar-bakery", ip: "203.0.113.7", userAgent: CHROME, referrer: "https://www.google.com/", ownHost: "bolsite.app", now })).toBe("counted");
    const [fn, args] = calls.rpc[0] as [string, Record<string, string>];
    expect(fn).toBe("record_page_view");
    expect(args).toMatchObject({ p_project: PROJECT, p_day: "2026-12-22", p_referrer: "google.com" });
    expect(args.p_visitor).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(args)).not.toContain("203.0.113.7");
    // Same person: same key today, a different key tomorrow; another device: another key.
    expect(visitorHash("203.0.113.7", CHROME, "2026-12-22")).toBe(args.p_visitor);
    expect(visitorHash("203.0.113.7", CHROME, "2026-12-23")).not.toBe(args.p_visitor);
    expect(visitorHash("203.0.113.7", IPHONE, "2026-12-22")).not.toBe(args.p_visitor);
  });

  it("ignores bots and unpublished or invalid sites", async () => {
    expect(await recordView(makeDb() as never, { slug: "sugar-bakery", ip: "1.1.1.1", userAgent: "Googlebot/2.1", referrer: "", ownHost: "x" })).toBe("bot");
    expect(calls.rpc).toHaveLength(0);
    expect(await recordView(makeDb(false) as never, { slug: "draft-site", ip: "1.1.1.1", userAgent: CHROME, referrer: "", ownHost: "x" })).toBe("not-found");
    expect(await recordView(makeDb() as never, { slug: "Bad Slug!", ip: "1.1.1.1", userAgent: CHROME, referrer: "", ownHost: "x" })).toBe("not-found");
    expect(calls.rpc).toHaveLength(0);
  });

  it("the beacon route always answers 204, counts real browsers, skips bots, refuses big bodies, and rate-limits reload loops", async () => {
    const send = (ua: string, body = JSON.stringify({ r: "https://instagram.com/" }), ip = "198.51.100.20") =>
      route.POST(new Request("http://localhost:3000/api/public/sites/sugar-bakery/view", { method: "POST", headers: { "user-agent": ua, "x-forwarded-for": ip, "content-type": "text/plain" }, body }), {
        params: Promise.resolve({ slug: "sugar-bakery" }),
      });
    const db = makeDb();
    h.db = db;
    expect((await send(CHROME)).status).toBe(204);
    expect(calls.rpc).toHaveLength(1);
    expect((calls.rpc[0] as [string, Record<string, string>])[1].p_referrer).toBe("instagram.com");
    expect((await send("facebookexternalhit/1.1")).status).toBe(204);
    expect(calls.rpc).toHaveLength(1);
    expect((await send(CHROME, "x".repeat(2000))).status).toBe(413);
    for (let i = 0; i < 40; i++) await send(ANDROID, "{}", "198.51.100.99");
    expect(calls.rpc.length).toBe(1 + 30); // the 31st+ view in a minute from one visitor is not counted
  });
});
