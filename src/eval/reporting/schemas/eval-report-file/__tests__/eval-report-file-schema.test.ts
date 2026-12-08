import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import type { EvalReport } from "#src/eval/models/eval-report/eval-report.js";
import { EvalReportJsonSchema } from "#src/eval/reporting/schemas/eval-report-file/eval-report-file-schema.js";
import { EvalReportWireSchema } from "#src/eval/schemas/eval-report/eval-report-schema.js";

describe("EvalReportJsonSchema", () => {
  const report: EvalReport = {
    cases: [
      {
        dataset: "d",
        caseId: "a",
        run: 0,
        reviewer: "claude",
        valid: true,
        problems: [],
        proposedOutcome: "APPROVED",
        score: { dataset: "d", case_id: "a", exhaustive: false, issue_count: 1, matches: [], missed_issue_ids: ["x"], unmatched_finding_indexes: [], recall: 0, cost_usd: 1, duration_ms: 2 },
      },
      {
        dataset: "d",
        caseId: "b",
        run: 1,
        reviewer: "claude",
        valid: false,
        problems: ["limit"],
        usageLimit: { resetsAt: new Date("2026-12-01T07:00:00Z"), resetText: "7am", limitType: "five_hour" },
      },
    ],
    aggregate: { d: { cases: [], overall: { runs: 1, recall: { mean: 0, stddev: 0 } } } },
    noiseFloor: [{ dataset: "d", repeats: 2, recall: { mean: 0.5, sd: 0.1, min: 0.4, max: 0.6 }, meanCaseSd: 0.2 }],
    invalidRuns: 1,
    meta: {
      reviewer: "claude",
      model: "m",
      judgeModel: "jm",
      judgePromptSha256: "j",
      reviewerPromptSha256: "r",
      claudeCodeVersion: "2.1.322",
      requireFileCoverage: true,
      ensembleLenses: ["correctness", "design"],
      lensModel: "lens-m",
      lensMaxTurns: 40,
      lensTemplateSha256: "t",
      lensPromptSha256: { design: "d", correctness: "c" },
      commit: "c",
      truncated: true,
      stopReason: "usage-limit",
    },
  };

  it("reads back exactly what the wire schema wrote, with camelCase keys and a Date reset time", () => {
    const text = JSON.stringify(EvalReportWireSchema.parse(report));

    expect(EvalReportJsonSchema.parse(text)).toEqual(report);
  });

  it("reads a report whose optional fields are absent", () => {
    const bare: EvalReport = { cases: [], aggregate: {}, noiseFloor: [], invalidRuns: 0, meta: { ...report.meta, truncated: false, stopReason: undefined } };

    expect(EvalReportJsonSchema.parse(JSON.stringify(EvalReportWireSchema.parse(bare)))).toEqual(bare);
  });

  it("reads a run with an unknown cost or duration back as unknown, and a report without a model", () => {
    const unmeasured: EvalReport = {
      ...report,
      cases: [{ ...report.cases[0]!, costUnknown: true, durationUnknown: true, score: { ...report.cases[0]!.score!, cost_usd: 0, duration_ms: 0 } }],
      meta: { ...report.meta, model: undefined, stopReason: "interrupted" },
    };

    const text = JSON.stringify(EvalReportWireSchema.parse(unmeasured));

    expect(JSON.parse(text).cases[0].score).not.toHaveProperty("cost_usd");
    expect(JSON.parse(text).meta).not.toHaveProperty("model");
    expect(EvalReportJsonSchema.parse(text)).toEqual({ ...unmeasured, meta: { ...unmeasured.meta, model: undefined } });
  });

  it("validates each run's score", () => {
    const wire = JSON.parse(JSON.stringify(EvalReportWireSchema.parse(report)));
    wire.cases[0].score = { ...wire.cases[0].score, recall: "high" };

    expect(() => EvalReportJsonSchema.parse(JSON.stringify(wire))).toThrow(ZodError);
  });

  it("rejects text that is not JSON", () => {
    expect(() => EvalReportJsonSchema.parse("{nope")).toThrow(/the eval report is not valid JSON/);
  });

  it("rejects a report with a missing section", () => {
    expect(() => EvalReportJsonSchema.parse(JSON.stringify({ cases: [] }))).toThrow(ZodError);
  });
});
