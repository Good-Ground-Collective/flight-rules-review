import { describe, expect, it } from "vitest";
import { evalReportFixtures as fixtures } from "#src/eval/reporting/__tests__/fixtures/eval-report-fixtures.js";
import { ScorerReportAssembler } from "#src/eval/reporting/services/report-assembler/report-assembler.js";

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

  it("leaves a run with an unknown cost out of the cost aggregates only", () => {
    const unknown = { ...fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 }), costUnknown: true };
    const known = fixtures.scoredRun({ caseId: "b", run: 0, recall: 1, costUsd: 3 });

    const { overall } = assembler.assemble({ cases: [unknown, known], meta: fixtures.meta() }).aggregate["planted-bugs-v1"]!;

    expect(overall).toMatchObject({ runs: 2, cost_usd: { mean: 3 }, duration_ms: { mean: 1000 } });
  });

  it("omits the cost aggregate when no run reported a cost", () => {
    const unknown = { ...fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 }), costUnknown: true };

    const { overall } = assembler.assemble({ cases: [unknown], meta: fixtures.meta() }).aggregate["planted-bugs-v1"]!;

    expect(overall.cost_usd).toBeUndefined();
  });

  it("leaves the incomplete repeat of a cut-short run out of the noise floor, but not of a complete run", () => {
    const cases = [
      fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 }),
      fixtures.scoredRun({ caseId: "b", run: 0, recall: 1 }),
      fixtures.scoredRun({ caseId: "a", run: 1, recall: 0 }),
    ];

    expect(assembler.assemble({ cases, meta: fixtures.meta(), stopReason: "cost-cap" }).noiseFloor[0]).toMatchObject({ repeats: 1, recall: { mean: 1 } });
    expect(assembler.assemble({ cases, meta: fixtures.meta() }).noiseFloor[0]).toMatchObject({ repeats: 2 });
  });
});
