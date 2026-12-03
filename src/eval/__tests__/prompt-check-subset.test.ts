import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CaseSubsetSchema } from "#src/eval/schemas/case-subset/case-subset-schema.js";
import { PlantedCaseJsonSchema } from "#src/eval/schemas/planted-case/planted-case-schema.js";

describe("eval/subsets/prompt-check.json", () => {
  const evalDir = fileURLToPath(new URL("../../../eval", import.meta.url));
  const subset = CaseSubsetSchema.parse(JSON.parse(readFileSync(join(evalDir, "subsets", "prompt-check.json"), "utf8")));
  const casesDir = join(evalDir, "datasets", subset.dataset, "cases");
  const classesOf = (caseId: string) => PlantedCaseJsonSchema.parse(readFileSync(join(casesDir, caseId, "case.json"), "utf8")).plant.classes;
  const everyClass = new Set(globSync("*/case.json", { cwd: casesDir }).flatMap((path) => classesOf(path.split("/")[0] ?? "")));

  it("names only cases that exist in its dataset, once each", () => {
    for (const caseId of subset.caseIds) expect(() => classesOf(caseId)).not.toThrow();
    expect(new Set(subset.caseIds).size).toBe(subset.caseIds.length);
  });

  it("covers every bug class the dataset plants", () => {
    const covered = new Set(subset.caseIds.flatMap(classesOf));

    expect([...covered].sort()).toEqual([...everyClass].sort());
  });

  it("includes the stage-deleted-paths missing-test case", () => {
    expect(subset.caseIds).toContain("flight-rules-stage-deleted-paths-missing-test");
  });

  it("stays a cheap subset", () => {
    expect(subset.caseIds.length).toBeLessThanOrEqual(10);
  });
});
