import { describe, expect, it } from "vitest";
import { BaselineFileSchema } from "#src/eval/baseline/schemas/baseline-file/baseline-file-schema.js";

describe("BaselineFileSchema", () => {
  const file = {
    meta: { judge_model: "judge-1", judge_prompt_sha256: "abc", reviewer: "claude" },
    aggregate: { "planted-bugs-v1": { cases: [{ case_id: "a", recall: { mean: 0.5, stddev: 0.1 } }, { case_id: "b" }], overall: { runs: 2 } } },
    noise_floor: [{ dataset: "planted-bugs-v1", repeats: 5, recall: { mean: 0.9, sd: 0.02, min: 0.8, max: 1 } }],
  };

  it("maps the judge, each case's mean recall and the dataset's spread", () => {
    expect(BaselineFileSchema.parse(file)).toEqual({
      judgeModel: "judge-1",
      judgePromptSha256: "abc",
      requireFileCoverage: false,
      ensembleLenses: [],
      datasets: { "planted-bugs-v1": { caseRecalls: { a: 0.5 }, recallSd: 0.02, repeats: 5 } },
    });
  });

  it("reads the recorded file-coverage setting and treats a baseline recorded before it existed as not required", () => {
    expect(BaselineFileSchema.parse({ ...file, meta: { ...file.meta, require_file_coverage: true } }).requireFileCoverage).toBe(true);
    expect(BaselineFileSchema.parse(file).requireFileCoverage).toBe(false);
  });

  it("reads the recorded lens passes and treats a baseline recorded before they existed as a single pass", () => {
    expect(BaselineFileSchema.parse({ ...file, meta: { ...file.meta, ensemble_lenses: ["correctness", "design"] } }).ensembleLenses).toEqual(["correctness", "design"]);
    expect(BaselineFileSchema.parse(file).ensembleLenses).toEqual([]);
  });

  it("reads the recorded lens model and turn budget, and leaves them out for a baseline without lens passes", () => {
    const parsed = BaselineFileSchema.parse({ ...file, meta: { ...file.meta, ensemble_lenses: ["design"], lens_model: "m1", lens_max_turns: 40 } });

    expect(parsed).toMatchObject({ lensModel: "m1", lensMaxTurns: 40 });
    expect(Object.keys(BaselineFileSchema.parse(file))).not.toContain("lensModel");
  });

  it("reads the recorded lens prompt hashes, and leaves them out for a baseline recorded without them", () => {
    const parsed = BaselineFileSchema.parse({ ...file, meta: { ...file.meta, ensemble_lenses: ["design"], lens_template_sha256: "t", lens_prompt_sha256: { design: "b" } } });

    expect(parsed).toMatchObject({ lensTemplateSha256: "t", lensPromptSha256: { design: "b" } });
    expect(Object.keys(BaselineFileSchema.parse(file))).not.toContain("lensTemplateSha256");
    expect(Object.keys(BaselineFileSchema.parse(file))).not.toContain("lensPromptSha256");
  });

  it("leaves the spread out for a dataset with no noise floor", () => {
    expect(BaselineFileSchema.parse({ ...file, noise_floor: [] }).datasets["planted-bugs-v1"]).toEqual({ caseRecalls: { a: 0.5 } });
  });
});
