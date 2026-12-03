import type { CaseScore } from "@good-ground-collective/flight-rules/review/eval";
import type { EvalCaseRun, EvalReport, EvalReportMeta } from "#src/eval/models/eval-report/eval-report.js";
import { reportAssembler } from "#src/eval/reporting/services/report-assembler/report-assembler.js";

/** Builds scored runs and the reports of shards that tests merge. */
export class EvalReportFixtures {
  meta(overrides: Partial<Omit<EvalReportMeta, "truncated" | "stopReason">> = {}): Omit<EvalReportMeta, "truncated" | "stopReason"> {
    return {
      reviewer: "claude",
      model: "claude-opus-5-5",
      judgeModel: "claude-sonnet-5-5",
      judgePromptSha256: "j".repeat(64),
      reviewerPromptSha256: "r".repeat(64),
      claudeCodeVersion: "2.1.322 (Claude Code)",
      requireFileCoverage: false,
      ensembleLenses: [],
      commit: "e".repeat(40),
      ...overrides,
    };
  }

  score(overrides: Partial<CaseScore> & { dataset: string; case_id: string }): CaseScore {
    return { exhaustive: false, issue_count: 2, matches: [], missed_issue_ids: [], unmatched_finding_indexes: [], recall: 1, precision: 1, cost_usd: 1, duration_ms: 1000, ...overrides };
  }

  scoredRun(overrides: { dataset?: string; caseId: string; run: number; recall: number; costUsd?: number }): EvalCaseRun {
    const dataset = overrides.dataset ?? "planted-bugs-v1";
    return {
      dataset,
      caseId: overrides.caseId,
      run: overrides.run,
      reviewer: "claude",
      valid: true,
      problems: [],
      proposedOutcome: "CHANGES_NEEDED",
      score: this.score({ dataset, case_id: overrides.caseId, recall: overrides.recall, cost_usd: overrides.costUsd ?? 1 }),
    };
  }

  invalidRun(overrides: { dataset?: string; caseId: string; run: number; usageLimit?: boolean }): EvalCaseRun {
    return {
      dataset: overrides.dataset ?? "planted-bugs-v1",
      caseId: overrides.caseId,
      run: overrides.run,
      reviewer: "claude",
      valid: false,
      problems: ["the reviewer returned no structured review"],
      ...(overrides.usageLimit === true ? { usageLimit: { resetText: "7am (UTC)", limitType: "five_hour" } } : {}),
    };
  }

  report(cases: EvalCaseRun[], options: { stopReason?: EvalReport["meta"]["stopReason"]; meta?: Partial<Omit<EvalReportMeta, "truncated" | "stopReason">> } = {}): EvalReport {
    return reportAssembler.assemble({ cases, meta: this.meta(options.meta), stopReason: options.stopReason });
  }
}

export const evalReportFixtures = new EvalReportFixtures();
