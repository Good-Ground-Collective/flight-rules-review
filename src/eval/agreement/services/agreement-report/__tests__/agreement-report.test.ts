import { describe, expect, it } from "vitest";
import { agreementReport } from "#src/eval/agreement/services/agreement-report/agreement-report.js";
import { judgeAgreement } from "#src/eval/agreement/services/judge-agreement/judge-agreement.js";

describe("TextAgreementReport", () => {
  const rated = (humanSame: boolean, judgeSame: boolean, index: number) => ({ pairId: `p-${index}`, humanSame, judgeSame });
  const details = (pairs: ReturnType<typeof rated>[], extra: { threshold?: number; notes?: string[] } = {}) => {
    const measure = judgeAgreement.measure(pairs);
    return {
      judgeModel: "judge-model",
      judgePromptSha256: "abc",
      measure,
      threshold: extra.threshold ?? 0.9,
      disagreements: measure.disagreements.map((pair) => ({ pairId: pair.pairId, caseId: "case-a", humanSame: pair.humanSame, judgeSame: pair.judgeSame, humanNote: "it only renames" })),
      notes: extra.notes,
      resultPath: "/out/result.json",
    };
  };

  it("reports a pass with the judge, kappa, the confusion matrix and no disagreements", () => {
    const text = agreementReport.render(details([rated(true, true, 0), rated(false, false, 1)]));

    expect(text).toContain("Judge judge-model (prompt sha256 abc)");
    expect(text).toContain("Raw agreement 2/2 = 1.000 (threshold 0.90): PASS");
    expect(text).toContain("Cohen's kappa 1.000");
    expect(text).toContain("human same             1                0");
    expect(text).toContain("No disagreements.");
    expect(text).toContain("Result: /out/result.json");
  });

  it("lists each disagreement with the human's note and says when the agreement misses the threshold", () => {
    const text = agreementReport.render(details([rated(true, true, 0), rated(true, false, 1), rated(false, true, 2)], { notes: ["Self-flip rate 0.000"] }));

    expect(text).toContain(": FAIL");
    expect(text).toContain("  p-1 case case-a: human same, judge different (it only renames)");
    expect(text).toContain("  p-2 case case-a: human different, judge same (it only renames)");
    expect(text).toContain("Self-flip rate 0.000");
  });

  it("explains an undefined kappa", () => {
    const text = agreementReport.render(details([rated(true, true, 0), rated(true, true, 1)]));

    expect(text).toContain("Cohen's kappa undefined (chance explains complete agreement)");
  });
});
