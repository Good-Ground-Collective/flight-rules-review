import { globSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PLANTED_BUGS_DATASET, PlantedCaseJsonSchema } from "#src/eval/schemas/planted-case/planted-case-schema.js";

const DATASETS = [
  { folder: "planted-bugs", dataset: PLANTED_BUGS_DATASET, minimumCases: 30 },
  { folder: "planted-bugs-hard", dataset: "planted-bugs-hard-v1", minimumCases: 10 },
];

/** Test-file conventions of the languages the datasets may draw from, by name. */
const TEST_FILE_PATTERNS = {
  jsTestFolder: /(^|\/)(__tests__|tests?)\//,
  jsTestSuffix: /\.(test|spec)\.[cm]?[jt]sx?$/,
  goTestFile: /_test\.go$/,
  apexTestClass: /Tests?\.cls$/,
};

const isTestFile = (path: string): boolean => Object.values(TEST_FILE_PATTERNS).some((pattern) => pattern.test(path));

describe("isTestFile", () => {
  it.each(["src/__tests__/a.ts", "test/a.js", "a.spec.tsx", "a.test.mjs", "pkg/a_test.go", "classes/AccountTest.cls", "classes/AccountTests.cls"])("treats %s as a test file", (path) => {
    expect(isTestFile(path)).toBe(true);
  });

  it.each(["src/a.ts", "classes/Account.cls", "classes/Contest.cls", "pkg/a.go", "src/contest.ts", "src/latest/a.ts", "src/contests/a.ts"])("treats %s as source", (path) => {
    expect(isTestFile(path)).toBe(false);
  });
});

describe.each(DATASETS)("$dataset manifests", ({ folder, dataset, minimumCases }) => {
  const casesDir = fileURLToPath(new URL(`../../../eval/datasets/${folder}/cases`, import.meta.url));
  const manifestPaths = globSync("*/case.json", { cwd: casesDir }).sort();
  const manifests = manifestPaths.map((path) => ({
    path,
    directory: basename(dirname(path)),
    parsed: PlantedCaseJsonSchema.safeParse(readFileSync(join(casesDir, path), "utf8")),
  }));

  it("finds the committed cases", () => {
    expect(manifestPaths.length).toBeGreaterThanOrEqual(minimumCases);
  });

  it.each(manifests)("$path parses as a planted case in its dataset", ({ parsed, directory }) => {
    expect(parsed.success, parsed.success ? "" : parsed.error.message).toBe(true);
    expect(parsed.data?.eval.dataset).toBe(dataset);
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

  it.each(manifests.filter(({ parsed }) => parsed.data?.plant.classes.includes("missing-test")))(
    "$path anchors its missing test at both a test file and a non-test file",
    ({ parsed }) => {
      for (const issue of parsed.data?.eval.issues ?? []) {
        const paths = [issue.path, ...(issue.also_at ?? []).map((anchor) => anchor.path)];

        expect(paths.filter(isTestFile), `${issue.id} anchors a test file`).not.toHaveLength(0);
        expect(paths.filter((path) => !isTestFile(path)), `${issue.id} anchors a non-test file`).not.toHaveLength(0);
      }
    },
  );

  it("uses each case id once", () => {
    const ids = manifests.map(({ parsed }) => parsed.data?.eval.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});
