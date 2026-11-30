import { globSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PLANTED_BUGS_DATASET, PlantedCaseJsonSchema } from "#src/eval/schemas/planted-case/planted-case-schema.js";

describe("planted-bugs-v1 manifests", () => {
  const casesDir = fileURLToPath(new URL("../../../eval/datasets/planted-bugs/cases", import.meta.url));
  const manifestPaths = globSync("*/case.json", { cwd: casesDir }).sort();
  const manifests = manifestPaths.map((path) => ({
    path,
    directory: basename(dirname(path)),
    parsed: PlantedCaseJsonSchema.safeParse(readFileSync(join(casesDir, path), "utf8")),
  }));

  it("finds the committed cases", () => {
    expect(manifestPaths.length).toBeGreaterThanOrEqual(30);
  });

  it.each(manifests)("$path parses as a planted case in the planted-bugs-v1 dataset", ({ parsed, directory }) => {
    expect(parsed.success, parsed.success ? "" : parsed.error.message).toBe(true);
    expect(parsed.data?.eval.dataset).toBe(PLANTED_BUGS_DATASET);
    expect(parsed.data?.eval.id).toBe(directory);
    expect(parsed.data?.eval.exhaustive).toBe(false);
  });

  it.each(manifests)("$path has a recorded head distinct from its base", ({ parsed }) => {
    expect(parsed.data?.eval.head_sha).toMatch(/^[0-9a-f]{40}$/);
    expect(parsed.data?.eval.head_sha).not.toBe("0".repeat(40));
    expect(parsed.data?.eval.head_sha).not.toBe(parsed.data?.eval.base_sha);
  });

  it.each(manifests)("$path has a plant.patch that is a non-empty unified diff", ({ parsed, directory }) => {
    const patch = readFileSync(join(casesDir, directory, parsed.data?.plant.patch ?? "plant.patch"), "utf8");

    expect(patch).toMatch(/^diff --git a\/\S+ b\/\S+$/m);
    expect(patch).toMatch(/^@@ -\d+(,\d+)? \+\d+(,\d+)? @@/m);
  });

  it("uses each case id once", () => {
    const ids = manifests.map(({ parsed }) => parsed.data?.eval.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});
