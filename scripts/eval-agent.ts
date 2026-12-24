/**
 * Live eval: sends the commands in tests/commands.md to a running /api/agent (real Groq calls), compares the returned
 * operations with the expected ones, appends the rows to results/eval.csv and rewrites results/eval-summary.md.
 *
 *   npm run eval:agent    all commands (about 4,100 tokens each: a full run uses most of the free tier's daily quota)
 *   npm run eval:report   no network: only rebuild and print the summary from eval.csv
 *
 * Env: EVAL_URL (default http://localhost:3000) · EVAL_IDS=E1,R2 · EVAL_LANG=roman,ur · EVAL_DELAY_MS (default 20000) ·
 *      EVAL_RUN (label for this run)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { describeActions, matchExpected, parseCommandsMd, type CommandCase } from "@/lib/eval/commands";
import { parseCsv, statsTable, summaryMd, toCsv, type EvalRow } from "@/lib/eval/report";
import { sampleSite } from "@/lib/sample-site";
import type { AgentAction } from "@/lib/tools";

const BASE_URL = process.env.EVAL_URL ?? "http://localhost:3000";
const DELAY = Number(process.env.EVAL_DELAY_MS ?? 20_000);
const RUN = `${new Date().toISOString().slice(0, 10)} ${process.env.EVAL_RUN ?? "live run"}`;
const CSV = "results/eval.csv";
const SUMMARY = "results/eval-summary.md";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function runCase(c: CommandCase): Promise<EvalRow> {
  const row = { command: c.command, language: c.lang, expected: c.expected, id: c.id, run: RUN };
  const body = JSON.stringify({
    command: c.command,
    site: c.siteLanguage === "urdu" ? { ...sampleSite, language: "ur" as const } : sampleSite,
    lastEditedSectionId: c.lastEditedSectionId ?? null,
    history: [],
  });
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    const res = await fetch(`${BASE_URL}/api/agent`, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    const data = (await res.json()) as {
      operations?: AgentAction[];
      clarification?: { question: string; options: string[] };
      error?: string;
      retryAfter?: number | null;
    };
    const latencyMs = Date.now() - started;
    if (res.status === 429) {
      // Waiting for the free tier is not the agent's latency: the clock restarts on the next attempt.
      // A long wait means the daily quota is gone: stop instead of recording quota errors as wrong answers.
      const wait = (data.retryAfter ?? 20) + 3;
      if (attempt > 3 || wait > 120) throw new Error(`Rate limited (retry after ${wait} s). Rows so far are saved.`);
      console.log(`  ${c.id}: rate limited, waiting ${Math.round(wait)} s`);
      await sleep(wait * 1000);
      continue;
    }
    if (data.error) return { ...row, actual: `ERROR ${res.status}: ${data.error}`, pass: false, latencyMs };
    const actions: AgentAction[] = data.clarification ? [{ op: "ask_clarification", args: data.clarification }] : (data.operations ?? []);
    const actual = data.clarification ? `ask_clarification "${data.clarification.question}"` : describeActions(actions);
    return { ...row, actual, pass: matchExpected(c.expected, actions, sampleSite).pass, latencyMs };
  }
}

it("evaluates tests/commands.md against /api/agent", async () => {
  mkdirSync("results", { recursive: true });
  const rows = existsSync(CSV) ? parseCsv(readFileSync(CSV, "utf8")) : [];

  if (process.env.npm_lifecycle_event !== "eval:report") {
    const ids = process.env.EVAL_IDS?.split(",").map((s) => s.trim());
    const langs = process.env.EVAL_LANG?.split(",").map((s) => s.trim());
    const cases = parseCommandsMd(readFileSync("tests/commands.md", "utf8")).filter(
      (c) => (!ids || ids.includes(c.id)) && (!langs || langs.includes(c.lang)),
    );
    console.log(`${RUN}: ${cases.length} command(s) against ${BASE_URL}, ${DELAY / 1000} s apart`);
    for (const [i, c] of cases.entries()) {
      if (i > 0) await sleep(DELAY);
      const row = await runCase(c);
      rows.push(row);
      writeFileSync(CSV, toCsv(rows)); // after every command, so an interrupted run keeps its results
      console.log(`${row.pass ? "PASS" : "FAIL"} ${row.id} ${row.latencyMs} ms "${row.command}" → ${row.actual}`);
    }
    console.log(`\n${RUN}\n${statsTable(rows.filter((r) => r.run === RUN))}`);
  }

  writeFileSync(SUMMARY, summaryMd(rows));
  console.log(`\n${summaryMd(rows)}\nWrote ${SUMMARY}`);
});
