import type { z } from "zod";
import { describe, expect, it } from "vitest";
import { evalCaseFixtures } from "#src/eval/__tests__/fixtures/eval-case-fixtures.js";
import { PlantedCaseSchema } from "#src/eval/schemas/planted-case/planted-case-schema.js";

describe("PlantedCaseSchema plant.patch", () => {
  const plantedCase = evalCaseFixtures.plantedCase();
  const manifest: z.input<typeof PlantedCaseSchema> = { ...plantedCase, source: { commit_sha: plantedCase.source.commitSha, pull_number: plantedCase.source.pullNumber, license: plantedCase.source.license } };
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
