import { describe, expect, it } from "vitest";
import type { Baseline } from "#src/eval/baseline/models/baseline/baseline.js";
import { RecordedBaselineComparer } from "#src/eval/baseline/services/baseline-comparer/baseline-comparer.js";
import {
  BaselineDatasetMissingError,
  EnsembleLensesMismatchError,
  FileCoverageMismatchError,
  JudgeMismatchError,
  LensSettingsMismatchError,
  NoComparableCasesError,
} from "#src/eval/baseline/services/baseline-comparer/baseline-comparer-errors.js";
import { evalReportFixtures as fixtures } from "#src/eval/reporting/__tests__/fixtures/eval-report-fixtures.js";

describe("RecordedBaselineComparer", () => {
  const comparer = new RecordedBaselineComparer();
  const meta = fixtures.meta();
  const baseline = (overrides: Partial<Baseline> = {}): Baseline => ({
    judgeModel: meta.judgeModel,
    judgePromptSha256: meta.judgePromptSha256,
    requireFileCoverage: false,
    ensembleLenses: [],
    datasets: { "planted-bugs-v1": { caseRecalls: { a: 1, b: 0.5, c: 1 }, recallSd: 0.05, repeats: 5 } },
    ...overrides,
  });
  const report = (recalls: Record<string, number>, options: Parameters<typeof fixtures.report>[1] = {}) =>
    fixtures.report(Object.entries(recalls).map(([caseId, recall]) => fixtures.scoredRun({ caseId, run: 0, recall })), options);

  it("reports a zero delta when the run matches the baseline", () => {
    const [dataset] = comparer.compare({ report: report({ a: 1, b: 0.5 }), baseline: baseline() }).datasets;

    expect(dataset).toMatchObject({ dataset: "planted-bugs-v1", baselineRecall: 0.75, runRecall: 0.75, delta: 0, baselineSd: 0.05, baselineRepeats: 5 });
  });

  it("reports a positive delta when the run recalls more", () => {
    const [dataset] = comparer.compare({ report: report({ a: 1, b: 1 }), baseline: baseline() }).datasets;

    expect(dataset?.delta).toBeCloseTo(0.25);
    expect(dataset?.cases).toEqual([
      { caseId: "a", baselineRecall: 1, runRecall: 1, delta: 0 },
      { caseId: "b", baselineRecall: 0.5, runRecall: 1, delta: 0.5 },
    ]);
  });

  it("reports a negative delta when the run recalls less", () => {
    const [dataset] = comparer.compare({ report: report({ a: 0, b: 0.5, c: 1 }), baseline: baseline() }).datasets;

    expect(dataset?.delta).toBeCloseTo(-1 / 3);
  });

  it("compares only the cases the run selected, not the whole baseline", () => {
    const [dataset] = comparer.compare({ report: report({ b: 0.5 }), baseline: baseline() }).datasets;

    expect(dataset).toMatchObject({ baselineRecall: 0.5, runRecall: 0.5 });
    expect(dataset?.cases).toHaveLength(1);
  });

  it("leaves out a case with no valid run and a case the baseline lacks, and names them", () => {
    const run = fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 }), fixtures.invalidRun({ caseId: "b", run: 0 }), fixtures.scoredRun({ caseId: "new", run: 0, recall: 1 })]);

    const [dataset] = comparer.compare({ report: run, baseline: baseline() }).datasets;

    expect(dataset?.cases.map((entry) => entry.caseId)).toEqual(["a"]);
    expect(dataset?.skipped).toEqual([
      { caseId: "b", reason: "no valid scored run" },
      { caseId: "new", reason: "not in the baseline" },
    ]);
  });

  it("omits the spread when the baseline holds none", () => {
    const [dataset] = comparer.compare({ report: report({ a: 1 }), baseline: baseline({ datasets: { "planted-bugs-v1": { caseRecalls: { a: 1 } } } }) }).datasets;

    expect(dataset).not.toHaveProperty("baselineSd");
  });

  it("refuses when the judge model differs", () => {
    expect(() => comparer.compare({ report: report({ a: 1 }), baseline: baseline({ judgeModel: "other-judge" }) })).toThrow(
      new JudgeMismatchError({ baselineJudge: `other-judge (prompt sha256 ${meta.judgePromptSha256})`, runJudge: `${meta.judgeModel} (prompt sha256 ${meta.judgePromptSha256})` }),
    );
  });

  it("refuses when the judge prompt hash differs", () => {
    expect(() => comparer.compare({ report: report({ a: 1 }), baseline: baseline({ judgePromptSha256: "x".repeat(64) }) })).toThrow(JudgeMismatchError);
  });

  it("refuses a run whose file-coverage setting differs from the baseline's", () => {
    expect(() => comparer.compare({ report: report({ a: 1 }, { meta: { requireFileCoverage: true } }), baseline: baseline() })).toThrow(
      new FileCoverageMismatchError({ baselineRequired: false, runRequired: true }),
    );
    expect(() => comparer.compare({ report: report({ a: 1 }), baseline: baseline({ requireFileCoverage: true }) })).toThrow(FileCoverageMismatchError);
  });

  it("compares runs that both required file coverage", () => {
    const [dataset] = comparer.compare({ report: report({ a: 1 }, { meta: { requireFileCoverage: true } }), baseline: baseline({ requireFileCoverage: true }) }).datasets;

    expect(dataset).toMatchObject({ delta: 0 });
  });

  it("refuses a run whose lens passes differ from the baseline's", () => {
    expect(() => comparer.compare({ report: report({ a: 1 }, { meta: { ensembleLenses: ["correctness"] } }), baseline: baseline() })).toThrow(
      new EnsembleLensesMismatchError({ baselineLenses: [], runLenses: ["correctness"] }),
    );
    expect(() => comparer.compare({ report: report({ a: 1 }), baseline: baseline({ ensembleLenses: ["design"] }) })).toThrow(EnsembleLensesMismatchError);
    expect(() => comparer.compare({ report: report({ a: 1 }, { meta: { ensembleLenses: ["design", "testing"] } }), baseline: baseline({ ensembleLenses: ["testing", "design"] }) })).toThrow(
      EnsembleLensesMismatchError,
    );
  });

  it("refuses a run whose lens model or turn budget differs from the baseline's", () => {
    const run = (meta: { lensModel?: string; lensMaxTurns?: number }) => report({ a: 1 }, { meta: { ensembleLenses: ["design"], ...meta } });
    const recorded = baseline({ ensembleLenses: ["design"], lensModel: "m1", lensMaxTurns: 40 });

    expect(() => comparer.compare({ report: run({ lensModel: "m2", lensMaxTurns: 40 }), baseline: recorded })).toThrow(
      new LensSettingsMismatchError({ baselineSettings: "m1, 40 turns", runSettings: "m2, 40 turns" }),
    );
    expect(() => comparer.compare({ report: run({ lensModel: "m1", lensMaxTurns: 50 }), baseline: recorded })).toThrow(LensSettingsMismatchError);
    expect(comparer.compare({ report: run({ lensModel: "m1", lensMaxTurns: 40 }), baseline: recorded }).datasets).toHaveLength(1);
  });

  it("refuses a run whose lens prompt hashes differ from the baseline's, in any key order", () => {
    const run = (lensTemplateSha256: string, lensPromptSha256: Record<string, string>) =>
      report({ a: 1 }, { meta: { ensembleLenses: ["design", "testing"], lensTemplateSha256, lensPromptSha256 } });
    const recorded = baseline({ ensembleLenses: ["design", "testing"], lensTemplateSha256: "t", lensPromptSha256: { design: "b", testing: "c" } });

    expect(() => comparer.compare({ report: run("t", { design: "x", testing: "c" }), baseline: recorded })).toThrow(
      new LensSettingsMismatchError({
        baselineSettings: "template (sha256 t), design (sha256 b), testing (sha256 c)",
        runSettings: "template (sha256 t), design (sha256 x), testing (sha256 c)",
      }),
    );
    expect(() => comparer.compare({ report: run("u", { design: "b", testing: "c" }), baseline: recorded })).toThrow(LensSettingsMismatchError);
    expect(comparer.compare({ report: run("t", { testing: "c", design: "b" }), baseline: recorded }).datasets).toHaveLength(1);
  });

  it("holds a baseline recorded before lens prompt hashes existed only to its lens model and turns", () => {
    const run = report({ a: 1 }, { meta: { ensembleLenses: ["design"], lensTemplateSha256: "t", lensPromptSha256: { design: "b" } } });

    expect(comparer.compare({ report: run, baseline: baseline({ ensembleLenses: ["design"] }) }).datasets).toHaveLength(1);
  });

  it("compares runs that both ran the same lens passes", () => {
    const lenses = ["correctness", "design"];
    const [dataset] = comparer.compare({ report: report({ a: 1 }, { meta: { ensembleLenses: lenses } }), baseline: baseline({ ensembleLenses: lenses }) }).datasets;

    expect(dataset).toMatchObject({ delta: 0 });
  });

  it("refuses a dataset the baseline lacks", () => {
    expect(() => comparer.compare({ report: report({ a: 1 }), baseline: baseline({ datasets: { other: { caseRecalls: {} } } }) })).toThrow(
      new BaselineDatasetMissingError({ dataset: "planted-bugs-v1", known: ["other"] }),
    );
  });

  it("refuses when no case is scored in both", () => {
    expect(() => comparer.compare({ report: fixtures.report([fixtures.invalidRun({ caseId: "a", run: 0 })]), baseline: baseline() })).toThrow(new NoComparableCasesError({ dataset: "planted-bugs-v1" }));
  });
});
