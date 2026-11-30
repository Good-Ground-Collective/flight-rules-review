import { describe, expect, it } from "vitest";
import { RejudgeResultWireSchema } from "#src/eval/agreement/schemas/rejudge-result/rejudge-result-schema.js";

describe("RejudgeResultWireSchema", () => {
  it("adds the repeats, the self-flip rate and the flipped pairs to the agreement figures", () => {
    const result = RejudgeResultWireSchema.parse({
      judgeModel: "jm",
      judgePromptSha256: "abc",
      pairs: 2,
      repeats: 3,
      agreed: 2,
      rawAgreement: 1,
      kappa: undefined,
      threshold: 0.9,
      passed: true,
      confusion: { sameSame: 2, sameDifferent: 0, differentSame: 0, differentDifferent: 0 },
      disagreements: [],
      flippedPairIds: ["p-2"],
      selfFlipRate: 0.5,
    });

    expect(result).toMatchObject({ repeats: 3, cohen_kappa: null, self_flip_rate: 0.5, flipped_pair_ids: ["p-2"], disagreements: [] });
  });
});
