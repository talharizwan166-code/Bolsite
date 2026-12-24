import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { describeActions } from "@/lib/eval/commands";
import { byLanguage, parseCsv, percentile, pickPerCommand, stats, summaryMd, toCsv, type EvalRow } from "@/lib/eval/report";

const row = (over: Partial<EvalRow> = {}): EvalRow => ({
  command: "undo", language: "en", expected: "undo", actual: "undo", pass: true, latencyMs: 100, id: "E1", run: "2026-01-01 a", ...over,
});

describe("eval.csv", () => {
  it("round-trips commas, quotes, newlines and Urdu", () => {
    const rows = [row({ command: 'heading ko "Taaza, Mithai" kar do', actual: "line 1\nline 2" }), row({ command: "رنگ نیلا کر دو", language: "ur", pass: false })];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  it("starts with the documented columns and refuses another header", () => {
    expect(toCsv([])).toMatch(/^command,language,expected,actual,pass,latency_ms/);
    expect(parseCsv("")).toEqual([]);
    expect(() => parseCsv("a,b\n1,2\n")).toThrow(/header/);
  });

  it("the committed file parses and covers every language", () => {
    const rows = parseCsv(readFileSync("results/eval.csv", "utf8"));
    expect(new Set(rows.map((r) => r.language))).toEqual(new Set(["en", "roman", "ur"]));
    expect(rows.every((r) => r.id && r.run && Number.isFinite(r.latencyMs))).toBe(true);
  });
});

describe("eval statistics", () => {
  it("nearest-rank percentiles", () => {
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile(Array.from({ length: 100 }, (_, i) => i + 1), 95)).toBe(95);
    expect(percentile([], 95)).toBeNull();
  });

  it("accuracy per language plus a total", () => {
    const s = byLanguage([row(), row({ pass: false, latencyMs: 300 }), row({ language: "ur" }), row({ language: "xx" })]);
    expect(s.map((x) => [x.label, x.passed, x.total])).toEqual([["English", 1, 2], ["Urdu script", 1, 1], ["xx", 1, 1], ["All", 3, 4]]);
    expect(s[0].avgMs).toBe(200);
    expect(stats("none", [])).toMatchObject({ total: 0, avgMs: null, p95Ms: null });
  });

  it("keeps first attempts and latest results apart, so a fix never hides the original failure", () => {
    const rows = [row({ pass: false, actual: "a|b" }), row({ run: "2026-01-02 b" })];
    expect(pickPerCommand(rows, "first")[0].pass).toBe(false);
    expect(pickPerCommand(rows, "last")[0].pass).toBe(true);
    const md = summaryMd(rows);
    expect(md).toContain("| English | 0/1 | 0.0%");
    expect(md).toContain("| English | 1/1 | 100.0%");
    expect(md).toContain("a\\|b");
    expect(summaryMd([row()])).toContain("None.");
  });

  it("describes actions briefly", () => {
    expect(describeActions([{ op: "undo" }, { op: "remove_section", args: { sectionId: "s1" } }, { op: "set_theme", args: { primary: "#111111" } }])).toBe(
      'undo; remove_section(s1); set_theme{"primary":"#111111"}',
    );
    expect(describeActions([{ op: "rename_site", args: { name: "x".repeat(200) } }])).toMatch(/…$/);
  });
});
