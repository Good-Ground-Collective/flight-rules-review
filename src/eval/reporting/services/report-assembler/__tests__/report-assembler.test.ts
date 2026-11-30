import type { EvalIssue } from "@good-ground-collective/flight-rules/review/eval";
import { describe, expect, it } from "vitest";
import { evalCaseFixtures } from "#src/eval/__tests__/fixtures/eval-case-fixtures.js";
import { evalReportFixtures as fixtures } from "#src/eval/reporting/__tests__/fixtures/eval-report-fixtures.js";
import { ScorerReportAssembler } from "#src/eval/reporting/services/report-assembler/report-assembler.js";
import { UnavailableJudge } from "#src/eval/reporting/services/report-assembler/unavailable-judge.js";
import { JudgeUnavailableError } from "#src/eval/reporting/services/report-assembler/unavailable-judge-errors.js";

describe("ScorerReportAssembler", () => {
  const assembler = new ScorerReportAssembler();

  it("aggregates valid runs per dataset and reports the noise floor and invalid count", () => {
    const report = assembler.assemble({
      cases: [fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 }), fixtures.scoredRun({ caseId: "a", run: 1, recall: 0 }), fixtures.invalidRun({ caseId: "b", run: 0 })],
      meta: fixtures.meta(),
    });

    expect(report.aggregate["planted-bugs-v1"]?.overall).toMatchObject({ runs: 2, recall: { mean: 0.5 } });
    expect(report.noiseFloor[0]).toMatchObject({ repeats: 2, recall: { mean: 0.5, min: 0, max: 1 }, meanCaseSd: Math.SQRT1_2 });
    expect(report.invalidRuns).toBe(1);
    expect(report.meta).toEqual({ ...fixtures.meta(), truncated: false });
  });

  it("marks the report truncated with the reason it stopped", () => {
    const report = assembler.assemble({ cases: [], meta: fixtures.meta(), stopReason: "cost-cap" });

    expect(report.meta).toMatchObject({ truncated: true, stopReason: "cost-cap" });
    expect(report.aggregate).toEqual({});
  });
});

describe("UnavailableJudge", () => {
  it("throws instead of giving a verdict", async () => {
    const issue = evalCaseFixtures.plantedCase().eval.issues[0] as EvalIssue;

    await expect(new UnavailableJudge().judge(issue)).rejects.toThrow(JudgeUnavailableError);
  });
});
