import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PlantedCaseSchema } from "#src/eval/schemas/planted-case/planted-case-schema.js";

describe("PlantedCaseSchema plant.patch", () => {
  const casesDir = fileURLToPath(new URL("../../../../../eval/datasets/planted-bugs/cases", import.meta.url));
  const manifest = JSON.parse(readFileSync(join(casesDir, globSync("*/case.json", { cwd: casesDir }).sort()[0]!), "utf8")) as { plant: { patch: string } };
  const withPatch = (patch: string) => PlantedCaseSchema.safeParse({ ...manifest, plant: { ...manifest.plant, patch } });

  it("accepts a bare file name", () => {
    expect(withPatch("plant.patch").success).toBe(true);
  });

  it.each([".", "..", "../plant.patch", "nested/plant.patch", "nested\\plant.patch"])("rejects %j with a message that says why", (patch) => {
    const result = withPatch(patch);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toContain("must be a bare file name in the case directory");
  });
});
