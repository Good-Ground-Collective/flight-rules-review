import { describe, expect, it } from "vitest";
import { AgreementResultWireSchema } from "#src/eval/agreement/schemas/agreement-result/agreement-result-schema.js";

describe("AgreementResultWireSchema", () => {
  const result = {
    judgeModel: "jm",
    judgePromptSha256: "abc",
    pairs: 4,
    agreed: 3,
    rawAgreement: 0.75,
    kappa: 0.5,
    threshold: 0.9,
    passed: false,
    confusion: { sameSame: 2, sameDifferent: 1, differentSame: 0, differentDifferent: 1 },
    disagreements: [{ pairId: "p-1", caseId: "case-a", humanSame: true, judgeSame: false, humanNote: "n", judgeReason: "r" }],
  };

  it("writes the judge, the figures, the named confusion matrix and each disagreement with snake_case keys", () => {
    expect(AgreementResultWireSchema.parse(result)).toEqual({
      judge_model: "jm",
      judge_prompt_sha256: "abc",
      pairs: 4,
      agreed: 3,
      raw_agreement: 0.75,
      cohen_kappa: 0.5,
      threshold: 0.9,
      passed: false,
      confusion: { human_same_judge_same: 2, human_same_judge_different: 1, human_different_judge_same: 0, human_different_judge_different: 1 },
      disagreements: [{ pair_id: "p-1", case_id: "case-a", human_same: true, judge_same: false, human_note: "n", judge_reason: "r" }],
    });
  });

  it("writes a null kappa when kappa is undefined", () => {
    expect(AgreementResultWireSchema.parse({ ...result, kappa: undefined }).cohen_kappa).toBeNull();
  });
});
