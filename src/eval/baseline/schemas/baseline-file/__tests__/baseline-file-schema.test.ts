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
      datasets: { "planted-bugs-v1": { caseRecalls: { a: 0.5 }, recallSd: 0.02, repeats: 5 } },
    });
  });

  it("leaves the spread out for a dataset with no noise floor", () => {
    expect(BaselineFileSchema.parse({ ...file, noise_floor: [] }).datasets["planted-bugs-v1"]).toEqual({ caseRecalls: { a: 0.5 } });
  });

  it("rejects a file without the judge identity", () => {
    expect(BaselineFileSchema.safeParse({ ...file, meta: { judge_model: "judge-1" } }).success).toBe(false);
  });
});
