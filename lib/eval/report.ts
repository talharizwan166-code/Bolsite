/**
 * results/eval.csv (one row per command per run, append-only) and the summary built from it.
 * Pure functions, used by scripts/eval-agent.ts and unit-tested.
 */

export type EvalRow = {
  command: string;
  language: string;
  expected: string;
  actual: string;
  pass: boolean;
  latencyMs: number;
  /** Command id in tests/commands.md. */
  id: string;
  /** Which run this row belongs to; starts with the date, e.g. "2026-12-20 week 4 full run". */
  run: string;
};

export const CSV_HEADER = ["command", "language", "expected", "actual", "pass", "latency_ms", "id", "run"] as const;

const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

export function toCsv(rows: readonly EvalRow[]): string {
  const lines = rows.map((r) =>
    [r.command, r.language, r.expected, r.actual, String(r.pass), String(r.latencyMs), r.id, r.run].map(cell).join(","),
  );
  return [CSV_HEADER.join(","), ...lines].join("\n") + "\n";
}

function parseCells(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (csv[i + 1] === '"') value += csv[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(value);
      value = "";
    } else if (c === "\n") {
      rows.push([...row, value]);
      row = [];
      value = "";
    } else if (c !== "\r") value += c;
  }
  if (value || row.length) rows.push([...row, value]);
  return rows;
}

export function parseCsv(csv: string): EvalRow[] {
  const [header, ...rows] = parseCells(csv.replace(/^\uFEFF/, ""));
  if (!header) return [];
  if (header.join() !== CSV_HEADER.join()) throw new Error(`Unexpected eval.csv header: ${header.join()}`);
  return rows.map(([command, language, expected, actual, pass, latencyMs, id, run]) => ({
    command, language, expected, actual, pass: pass === "true", latencyMs: Number(latencyMs), id, run,
  }));
}

/** Nearest-rank percentile (p in 0–100); null for an empty list. */
export function percentile(values: readonly number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

export type Stats = { label: string; passed: number; total: number; avgMs: number | null; medianMs: number | null; p95Ms: number | null };

export function stats(label: string, rows: readonly EvalRow[]): Stats {
  const ms = rows.map((r) => r.latencyMs);
  return {
    label,
    passed: rows.filter((r) => r.pass).length,
    total: rows.length,
    avgMs: ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length) : null,
    medianMs: percentile(ms, 50),
    p95Ms: percentile(ms, 95),
  };
}

const LANGUAGES: Record<string, string> = { en: "English", roman: "Roman Urdu", ur: "Urdu script" };

/** One line per language plus a total. */
export function byLanguage(rows: readonly EvalRow[]): Stats[] {
  const langs = [...new Set([...Object.keys(LANGUAGES), ...rows.map((r) => r.language)])];
  return [
    ...langs.map((l) => stats(LANGUAGES[l] ?? l, rows.filter((r) => r.language === l))).filter((s) => s.total > 0),
    stats("All", rows),
  ];
}

/** The first or last row of every command id, in file order. */
export function pickPerCommand(rows: readonly EvalRow[], which: "first" | "last"): EvalRow[] {
  const picked = new Map<string, EvalRow>();
  for (const r of rows) if (which === "last" || !picked.has(r.id)) picked.set(r.id, r);
  return [...picked.values()];
}

const ms = (v: number | null) => (v === null ? "-" : `${v.toLocaleString("en-US")} ms`);

export function statsTable(rows: readonly EvalRow[]): string {
  return [
    "| Language | Passed | Accuracy | Average | Median | p95 |",
    "| --- | --- | --- | --- | --- | --- |",
    ...byLanguage(rows).map(
      (s) => `| ${s.label} | ${s.passed}/${s.total} | ${((100 * s.passed) / Math.max(1, s.total)).toFixed(1)}% | ${ms(s.avgMs)} | ${ms(s.medianMs)} | ${ms(s.p95Ms)} |`,
    ),
  ].join("\n");
}

/** results/eval-summary.md */
export function summaryMd(rows: readonly EvalRow[]): string {
  const runs = [...new Set(rows.map((r) => r.run))];
  const failures = rows.filter((r) => !r.pass);
  return [
    "# Command accuracy and latency",
    "",
    "Generated from `eval.csv` by `npm run eval:report`. Do not edit by hand.",
    "",
    "## First attempt at every command",
    "",
    "Each command's first recorded live result, before any fix it led to. This is the fairest accuracy figure.",
    "",
    statsTable(pickPerCommand(rows, "first")),
    "",
    "## Latest result of every command",
    "",
    "The most recent result per command, after fixes. The rules were tuned on these same commands, so this is a regression check, not an estimate for unseen commands.",
    "",
    statsTable(pickPerCommand(rows, "last")),
    "",
    "## Every run",
    ...runs.flatMap((run) => ["", `### ${run}`, "", statsTable(rows.filter((r) => r.run === run))]),
    "",
    "## Every failure",
    "",
    ...(failures.length
      ? ["| Run | Id | Command | Got |", "| --- | --- | --- | --- |", ...failures.map((r) => `| ${r.run} | ${r.id} | ${r.command} | ${r.actual.replaceAll("|", "\\|")} |`)]
      : ["None."]),
    "",
  ].join("\n");
}
