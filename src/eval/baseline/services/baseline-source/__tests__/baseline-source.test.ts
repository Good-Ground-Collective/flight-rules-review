import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileBaselineSource } from "#src/eval/baseline/services/baseline-source/baseline-source.js";
import { BaselineInvalidError, BaselineUnreadableError } from "#src/eval/baseline/services/baseline-source/baseline-source-errors.js";

describe("FileBaselineSource", () => {
  let root: string;
  const source = new FileBaselineSource();

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "baseline-source-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("loads a metrics file as a baseline", () => {
    const path = join(root, "baseline.json");
    writeFileSync(path, JSON.stringify({ meta: { judge_model: "j", judge_prompt_sha256: "h" }, aggregate: { d: { cases: [{ case_id: "a", recall: { mean: 1 } }] } }, noise_floor: [] }));

    expect(source.load(path)).toEqual({ judgeModel: "j", judgePromptSha256: "h", requireFileCoverage: false, ensembleLenses: [], datasets: { d: { caseRecalls: { a: 1 } } } });
  });

  it("throws BaselineUnreadableError for a missing file", () => {
    expect(() => source.load(join(root, "none.json"))).toThrow(BaselineUnreadableError);
  });

  it("throws BaselineInvalidError for text that is not JSON", () => {
    const path = join(root, "bad.json");
    writeFileSync(path, "{");

    expect(() => source.load(path)).toThrow(new BaselineInvalidError({ path, detail: "it is not valid JSON" }));
  });

  it("throws BaselineInvalidError for JSON that is not a metrics file", () => {
    const path = join(root, "other.json");
    writeFileSync(path, "{}");

    expect(() => source.load(path)).toThrow(BaselineInvalidError);
  });
});
