import { describe, expect, it } from "vitest";
import type { EvalReport } from "#src/eval/models/eval-report/eval-report.js";
import { EvalReportWireSchema } from "#src/eval/schemas/eval-report/eval-report-schema.js";

describe("EvalReportWireSchema", () => {
  const report: EvalReport = {
    cases: [
      { dataset: "d", caseId: "a", run: 0, reviewer: "claude", valid: true, problems: [], proposedOutcome: "APPROVED" },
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
    aggregate: {},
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
      commit: "c",
      truncated: true,
      stopReason: "usage-limit",
    },
  };
  const written = () => JSON.parse(JSON.stringify(EvalReportWireSchema.parse(report)));

  it("writes the snake_case top-level keys", () => {
    expect(Object.keys(written()).sort()).toEqual(["aggregate", "cases", "invalid_runs", "meta", "noise_floor"]);
    expect(written().invalid_runs).toBe(1);
  });

  it("writes snake_case case keys and the usage limit with an ISO reset time", () => {
    const [first, second] = written().cases;

    expect(Object.keys(first).sort()).toEqual(["case_id", "dataset", "problems", "proposed_outcome", "reviewer", "run", "valid"]);
    expect(second.usage_limit).toEqual({ resets_at: "2026-12-01T07:00:00.000Z", reset_text: "7am", limit_type: "five_hour" });
  });

  it("writes snake_case meta and noise-floor keys", () => {
    expect(Object.keys(written().meta).sort()).toEqual([
      "claude_code_version",
      "commit",
      "ensemble_lenses",
      "judge_model",
      "judge_prompt_sha256",
      "lens_max_turns",
      "lens_model",
      "model",
      "require_file_coverage",
      "reviewer",
      "reviewer_prompt_sha256",
      "stop_reason",
      "truncated",
    ]);
    expect(written().noise_floor[0]).toEqual({ dataset: "d", repeats: 2, recall: { mean: 0.5, sd: 0.1, min: 0.4, max: 0.6 }, mean_case_sd: 0.2 });
  });
});
