/**
 * Live eval: runs every command in tests/commands.md against a running /api/agent (real Groq calls)
 * and writes a pass/fail table. Run with `npm run eval:commands` while `npm run dev` is up.
 *
 * Env: EVAL_URL (default http://localhost:3000) · EVAL_IDS=E1,R2 · EVAL_LANG=roman,ur · EVAL_DELAY_MS (default 40000,
 * because the Groq free tier allows only a few thousand tokens per minute) · EVAL_OUT (default results/commands.md)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { it } from "vitest";
import { describeActions, matchExpected, parseCommandsMd, type CommandCase } from "@/lib/eval/commands";
import { sampleSite } from "@/lib/sample-site";
import type { AgentAction } from "@/lib/tools";

const BASE_URL = process.env.EVAL_URL ?? "http://localhost:3000";
const DELAY = Number(process.env.EVAL_DELAY_MS ?? 40_000);
const OUT = process.env.EVAL_OUT ?? "results/commands.md";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Row = CommandCase & { actual: string; pass: boolean; reason?: string; ms: number; tokens?: number };

async function runCase(c: CommandCase): Promise<Row> {
  const body = {
    command: c.command,
    site: c.siteLanguage === "urdu" ? { ...sampleSite, language: "ur" as const } : sampleSite,
    lastEditedSectionId: c.lastEditedSectionId ?? null,
    history: [],
  };
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    const res = await fetch(`${BASE_URL}/api/agent`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json()) as {
      operations?: AgentAction[];
      clarification?: { question: string; options: string[] };
      error?: string;
      retryAfter?: number | null;
      meta?: { promptTokens?: number; completionTokens?: number };
    };
    const ms = Date.now() - started;
    if (res.status === 429 && attempt <= 3) {
      const wait = ((data.retryAfter ?? 20) + 3) * 1000;
      console.log(`  ${c.id}: rate limited, waiting ${Math.round(wait / 1000)} s`);
      await sleep(wait);
      continue;
    }
    if (data.error) return { ...c, actual: `ERROR ${res.status}: ${data.error}`, pass: false, reason: "error", ms };
    const actions: AgentAction[] = data.clarification ? [{ op: "ask_clarification", args: data.clarification }] : (data.operations ?? []);
    const m = matchExpected(c.expected, actions, sampleSite);
    const actual = data.clarification ? `ask_clarification "${data.clarification.question}"` : describeActions(actions);
    const tokens = (data.meta?.promptTokens ?? 0) + (data.meta?.completionTokens ?? 0);
    return { ...c, actual, pass: m.pass, reason: m.reason, ms, tokens };
  }
}

const esc = (s: string) => s.replaceAll("|", "\\|");

it("runs tests/commands.md against /api/agent", async () => {
  const ids = process.env.EVAL_IDS?.split(",").map((s) => s.trim());
  const langs = process.env.EVAL_LANG?.split(",").map((s) => s.trim());
  const cases = parseCommandsMd(readFileSync("tests/commands.md", "utf8")).filter(
    (c) => (!ids || ids.includes(c.id)) && (!langs || langs.includes(c.lang)),
  );
  console.log(`Running ${cases.length} command(s) against ${BASE_URL}, ${DELAY / 1000} s apart`);

  const rows: Row[] = [];
  for (const [i, c] of cases.entries()) {
    if (i > 0) await sleep(DELAY);
    const row = await runCase(c);
    rows.push(row);
    console.log(`${row.pass ? "PASS" : "FAIL"} ${c.id} "${c.command}" → ${row.actual}${row.reason ? ` (${row.reason})` : ""}`);
  }

  const byLang = new Map<string, { pass: number; total: number }>();
  for (const r of rows) {
    const s = byLang.get(r.lang) ?? { pass: 0, total: 0 };
    s.total++;
    if (r.pass) s.pass++;
    byLang.set(r.lang, s);
  }
  const passed = rows.filter((r) => r.pass).length;
  const avgMs = rows.length ? Math.round(rows.reduce((a, r) => a + r.ms, 0) / rows.length) : 0;
  const md = [
    `# Command eval (${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC)`,
    "",
    `**${passed}/${rows.length} passed** · avg latency ${avgMs} ms · ` +
      [...byLang].map(([l, s]) => `${l}: ${s.pass}/${s.total}`).join(" · "),
    "",
    "| id | lang | command | expected | actual | result | ms | tokens |",
    "|----|------|---------|----------|--------|--------|----|--------|",
    ...rows.map(
      (r) =>
        `| ${r.id} | ${r.lang} | ${esc(r.command)} | \`${esc(r.expected)}\` | ${esc(r.actual)} | ${r.pass ? "PASS" : `FAIL${r.reason ? ` (${r.reason})` : ""}`} | ${r.ms} | ${r.tokens ?? ""} |`,
    ),
    "",
  ].join("\n");
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, md);
  console.log(`\n${passed}/${rows.length} passed. Wrote ${OUT}`);
});
