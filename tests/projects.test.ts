import { describe, expect, it } from "vitest";
import { listProjects, makeProject, projectFromJson, projectToJson, saveProject, slugify } from "@/lib/projects";
import { sampleSite } from "@/lib/sample-site";

describe("projects", () => {
  it("round-trips through a .json backup, always as a NEW project", () => {
    const p = makeProject(sampleSite);
    const back = projectFromJson(projectToJson(p));
    expect(back.site).toEqual(p.site);
    expect(back.name).toBe("Sugar & Crumb Bakery");
    expect(back.id).not.toBe(p.id);
  });

  it("also accepts a bare site JSON, and rejects anything else with a readable message", () => {
    expect(projectFromJson(JSON.stringify(sampleSite)).site.name).toBe(sampleSite.name);
    expect(() => projectFromJson("{nope")).toThrow("not valid JSON");
    expect(() => projectFromJson(JSON.stringify({ hello: 1 }))).toThrow("not a BolSite project");
    expect(() => projectFromJson(JSON.stringify({ ...sampleSite, sections: [{ type: "evil" }] }))).toThrow();
  });

  it("keeps working when storage is unavailable (no IndexedDB here)", async () => {
    expect(await listProjects()).toEqual([]);
    expect(await saveProject(makeProject(sampleSite))).toBe(false);
  });

  it("makes file-name slugs", () => {
    expect(slugify("Sugar & Crumb Bakery")).toBe("sugar-and-crumb-bakery");
    expect(slugify("میٹھی")).toBe("my-site");
  });
});
