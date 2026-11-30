import { ReviewEvalScorer } from "@good-ground-collective/flight-rules/review/eval";
import type { AggregateReport, CaseAggregate } from "@good-ground-collective/flight-rules/review/eval";
import type { EvalCaseRun, EvalReport, EvalReportMeta, EvalStopReason } from "#src/eval/models/eval-report/eval-report.js";
import { UnavailableJudge } from "#src/eval/reporting/services/report-assembler/unavailable-judge.js";
import { noiseFloor, type RecallObservation } from "#src/eval/services/noise-floor/noise-floor.js";

export interface ReportAssemblyRequest {
  cases: readonly EvalCaseRun[];
  meta: Omit<EvalReportMeta, "truncated" | "stopReason">;
  /** Why the runs stop short of what was selected; absent when nothing was cut. */
  stopReason?: EvalStopReason;
}

/**
 * Turns finished case runs into the report: one aggregate and noise floor per dataset, built only from valid runs. A run
 * whose cost or duration is unknown is left out of that figure's aggregate instead of counting as zero. When the run was
 * cut short, a repeat with fewer case runs than the dataset's fullest repeat is incomplete and the noise floor leaves it out.
 */
export interface ReportAssembler {
  assemble(request: ReportAssemblyRequest): EvalReport;
}

/** Aggregates with the package's scorer and the recall noise floor, so a merged report is computed exactly as a single run's. */
export class ScorerReportAssembler implements ReportAssembler {
  private readonly scorer = new ReviewEvalScorer({ judge: new UnavailableJudge() });

  assemble(request: ReportAssemblyRequest): EvalReport {
    const cases = [...request.cases];
    const scored = cases.filter((entry) => entry.valid && entry.score !== undefined);
    const datasets = [...new Set(scored.map((entry) => entry.dataset))].sort();
    const aggregate: Record<string, AggregateReport> = {};
    for (const dataset of datasets) aggregate[dataset] = this.aggregateDataset(scored.filter((entry) => entry.dataset === dataset));

    const observations: RecallObservation[] = this.completeRepeats(cases, request.stopReason !== undefined).flatMap((entry) =>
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

  private aggregateDataset(entries: readonly EvalCaseRun[]): AggregateReport {
    const everything = this.scorer.aggregate(entries.flatMap((entry) => (entry.score === undefined ? [] : [entry.score])));
    const costed = this.scorer.aggregate(entries.flatMap((entry) => (entry.score === undefined || entry.costUnknown === true ? [] : [entry.score])));
    const timed = this.scorer.aggregate(entries.flatMap((entry) => (entry.score === undefined || entry.durationUnknown === true ? [] : [entry.score])));

    return {
      cases: everything.cases.map((aggregate) =>
        this.withMeasurements(aggregate, costed.cases.find((other) => other.case_id === aggregate.case_id), timed.cases.find((other) => other.case_id === aggregate.case_id)),
      ),
      overall: this.withMeasurements(everything.overall, costed.overall, timed.overall),
    };
  }

  private withMeasurements<T extends Pick<CaseAggregate, "cost_usd" | "duration_ms">>(aggregate: T, costed: Pick<CaseAggregate, "cost_usd"> | undefined, timed: Pick<CaseAggregate, "duration_ms"> | undefined): T {
    const measured = { ...aggregate, cost_usd: costed?.cost_usd, duration_ms: timed?.duration_ms };
    if (measured.cost_usd === undefined) delete measured.cost_usd;
    if (measured.duration_ms === undefined) delete measured.duration_ms;
    return measured;
  }

  private completeRepeats(cases: readonly EvalCaseRun[], cutShort: boolean): EvalCaseRun[] {
    if (!cutShort) return [...cases];

    const sizes = new Map<string, Map<number, number>>();
    for (const entry of cases) {
      const repeats = sizes.get(entry.dataset) ?? new Map<number, number>();
      repeats.set(entry.run, (repeats.get(entry.run) ?? 0) + 1);
      sizes.set(entry.dataset, repeats);
    }

    return cases.filter((entry) => {
      const repeats = sizes.get(entry.dataset) ?? new Map<number, number>();
      return repeats.get(entry.run) === Math.max(...repeats.values());
    });
  }
}

export const reportAssembler: ReportAssembler = new ScorerReportAssembler();
