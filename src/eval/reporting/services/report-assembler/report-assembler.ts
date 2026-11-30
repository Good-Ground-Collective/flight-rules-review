import { ReviewEvalScorer } from "@good-ground-collective/flight-rules/review/eval";
import type { AggregateReport } from "@good-ground-collective/flight-rules/review/eval";
import type { EvalCaseRun, EvalReport, EvalReportMeta, EvalStopReason } from "#src/eval/models/eval-report/eval-report.js";
import { UnavailableJudge } from "#src/eval/reporting/services/report-assembler/unavailable-judge.js";
import { noiseFloor, type RecallObservation } from "#src/eval/services/noise-floor/noise-floor.js";

export interface ReportAssemblyRequest {
  cases: readonly EvalCaseRun[];
  meta: Omit<EvalReportMeta, "truncated" | "stopReason">;
  /** Why the runs stop short of what was selected; absent when nothing was cut. */
  stopReason?: EvalStopReason;
}

/** Turns finished case runs into the report: one aggregate and noise floor per dataset, built only from valid runs. */
export interface ReportAssembler {
  assemble(request: ReportAssemblyRequest): EvalReport;
}

/** Aggregates with the package's scorer and the recall noise floor, so a merged report is computed exactly as a single run's. */
export class ScorerReportAssembler implements ReportAssembler {
  private readonly scorer = new ReviewEvalScorer({ judge: new UnavailableJudge() });

  assemble(request: ReportAssemblyRequest): EvalReport {
    const cases = [...request.cases];
    const scored = cases.flatMap((entry) => (entry.valid && entry.score !== undefined ? [entry.score] : []));
    const datasets = [...new Set(scored.map((score) => score.dataset))].sort();
    const aggregate: Record<string, AggregateReport> = {};
    for (const dataset of datasets) aggregate[dataset] = this.scorer.aggregate(scored.filter((score) => score.dataset === dataset));

    const observations: RecallObservation[] = cases.flatMap((entry) =>
      entry.score?.recall === undefined ? [] : [{ dataset: entry.dataset, caseId: entry.caseId, run: entry.run, recall: entry.score.recall }],
    );
    return {
      cases,
      aggregate,
      noiseFloor: noiseFloor.compute(observations),
      invalidRuns: cases.filter((entry) => !entry.valid).length,
      meta: { ...request.meta, truncated: request.stopReason !== undefined, ...(request.stopReason === undefined ? {} : { stopReason: request.stopReason }) },
    };
  }
}

export const reportAssembler: ReportAssembler = new ScorerReportAssembler();
