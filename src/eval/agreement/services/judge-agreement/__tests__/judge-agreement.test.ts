import { describe, expect, it } from "vitest";
import type { RatedPair } from "#src/eval/agreement/models/rated-pair/rated-pair.js";
import { judgeAgreement } from "#src/eval/agreement/services/judge-agreement/judge-agreement.js";
import { NoRatedPairsError } from "#src/eval/agreement/services/judge-agreement/judge-agreement-errors.js";

describe("CohenJudgeAgreement", () => {
  const pairs = (counts: { sameSame?: number; sameDifferent?: number; differentSame?: number; differentDifferent?: number }): RatedPair[] => {
    const rated: RatedPair[] = [];
    const add = (count: number | undefined, humanSame: boolean, judgeSame: boolean) => {
      for (let index = 0; index < (count ?? 0); index += 1) rated.push({ pairId: `p${rated.length}`, humanSame, judgeSame });
    };
    add(counts.sameSame, true, true);
    add(counts.sameDifferent, true, false);
    add(counts.differentSame, false, true);
    add(counts.differentDifferent, false, false);
    return rated;
  };

  it("gives agreement 1, kappa 1 and no disagreements for a judge that always matches the human", () => {
    const measure = judgeAgreement.measure(pairs({ sameSame: 20, differentDifferent: 20 }));

    expect(measure).toEqual({ pairs: 40, agreed: 40, rawAgreement: 1, kappa: 1, confusion: { sameSame: 20, sameDifferent: 0, differentSame: 0, differentDifferent: 20 }, disagreements: [] });
  });

  it("gives kappa 0 when the judge agrees only as often as chance predicts", () => {
    const measure = judgeAgreement.measure(pairs({ sameSame: 10, sameDifferent: 10, differentSame: 10, differentDifferent: 10 }));

    expect(measure.rawAgreement).toBe(0.5);
    expect(measure.kappa).toBe(0);
    expect(measure.disagreements).toHaveLength(20);
  });

  it("gives a negative kappa when the judge disagrees more often than chance predicts", () => {
    const measure = judgeAgreement.measure(pairs({ sameDifferent: 5, differentSame: 5 }));

    expect(measure.rawAgreement).toBe(0);
    expect(measure.kappa).toBe(-1);
  });

  it("gives kappa 0 despite 95% raw agreement when a judge that never says same meets a rare same label", () => {
    const measure = judgeAgreement.measure(pairs({ sameSame: 0, sameDifferent: 5, differentSame: 0, differentDifferent: 95 }));

    expect(measure.rawAgreement).toBe(0.95);
    expect(measure.kappa).toBe(0);
  });

  it("computes kappa from the marginals for an imbalanced judge that is mostly right", () => {
    const measure = judgeAgreement.measure(pairs({ sameSame: 40, sameDifferent: 10, differentSame: 5, differentDifferent: 45 }));

    expect(measure.rawAgreement).toBe(0.85);
    expect(measure.kappa).toBeCloseTo(0.7, 10);
  });

  it("leaves kappa undefined and agreement 1 when both raters gave every pair the same answer", () => {
    const measure = judgeAgreement.measure(pairs({ sameSame: 12 }));

    expect(measure.rawAgreement).toBe(1);
    expect(measure.kappa).toBeUndefined();
  });

  it("lists the disagreements in the order the pairs were given", () => {
    const rated: RatedPair[] = [
      { pairId: "a", humanSame: true, judgeSame: true },
      { pairId: "b", humanSame: true, judgeSame: false },
      { pairId: "c", humanSame: false, judgeSame: true },
    ];

    expect(judgeAgreement.measure(rated).disagreements.map((pair) => pair.pairId)).toEqual(["b", "c"]);
  });

  it("refuses to measure agreement over no pairs", () => {
    expect(() => judgeAgreement.measure([])).toThrow(NoRatedPairsError);
  });
});
