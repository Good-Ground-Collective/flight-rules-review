import type { AggregateReport, CaseAggregate, CaseScore, MetricSummary } from "@good-ground-collective/flight-rules/review/eval";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

/** The lens prompt hashes a run or baseline recorded. */
export interface LensPromptDigests {
  lensTemplateSha256?: string;
  lensPromptSha256?: Record<string, string>;
}

/**
 * One readable key for a set of lens prompt hashes, independent of key order: two runs used the same lens prompts exactly
 * when their keys are equal. Shard merging and baseline comparison both compare and report these keys.
 */
export const lensPromptsKey = (digests: LensPromptDigests): string => {
  const { lensTemplateSha256, lensPromptSha256 } = digests;
  if (lensTemplateSha256 === undefined && lensPromptSha256 === undefined) return "not used";

  const lenses = Object.entries(lensPromptSha256 ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([lens, sha256]) => `${lens} (sha256 ${sha256})`);
  return [`template (sha256 ${lensTemplateSha256 ?? "none"})`, ...lenses].join(", ");
};

/** The cost and duration summaries an aggregate carries when its runs reported them. */
export interface Measurements {
  cost_usd?: MetricSummary;
  duration_ms?: MetricSummary;
}

/** A case's aggregate as the eval reports it: its cost or duration is left out when a run did not report one. */
export type ReportedCaseAggregate = Omit<CaseAggregate, "cost_usd" | "duration_ms"> & Partial<Pick<CaseAggregate, "cost_usd" | "duration_ms">>;

/** One dataset's aggregate, with each case's measurements optional as in `ReportedCaseAggregate`. */
export type DatasetAggregate = Omit<AggregateReport, "cases"> & { cases: ReportedCaseAggregate[] };

/** One review of one case at one repeat. `score` is the package's own shape and keeps its wire keys. */
export interface EvalCaseRun {
  dataset: string;
  caseId: string;
  /** The zero-based repeat this review belongs to. */
  run: number;
  reviewer: string;
  /** False when the run could not be scored; such a run has no `score` and is left out of every aggregate. */
  valid: boolean;
  problems: string[];
  /** True when the session reported no cost. The score's `cost_usd` is then a placeholder and the run is left out of the cost aggregates. */
  costUnknown?: boolean;
  /** True when the session reported no duration. The score's `duration_ms` is then a placeholder and the run is left out of the duration aggregates. */
  durationUnknown?: boolean;
  usageLimit?: UsageLimit;
  /** The outcome the reviewer proposed. It is not planned against GitHub evidence, so it is not the outcome a live pass would reach. */
  proposedOutcome?: string;
  score?: CaseScore;
}

/** Recall across the repeats of one dataset: the spread a prompt or method change has to beat. */
export interface DatasetNoiseFloor {
  dataset: string;
  /** How many repeats contributed a recall value. */
  repeats: number;
  /** One recall value per repeat, summarised. `sd` is the sample standard deviation and is absent for a single repeat. */
  recall: { mean: number; sd?: number; min: number; max: number };
  /** The mean over cases of each case's recall sd across repeats; absent when no case was scored at least twice. */
  meanCaseSd?: number;
}

/**
 * Why a report stops short of every selected case and repeat. `interrupted` marks a report saved while its run was still
 * going: it is what remains when the process is cancelled or times out.
 */
export type EvalStopReason = "cost-cap" | "usage-limit" | "missing-shards" | "interrupted";

export interface EvalReportMeta {
  reviewer: string;
  /** The reviewer model; absent for the oracle and empty reviewers, which run no model. */
  model?: string;
  judgeModel: string;
  judgePromptSha256: string;
  reviewerPromptSha256: string;
  claudeCodeVersion: string;
  /** Whether the reviews were asked for, and held to, file coverage. The reviewer prompt hash covers the unrendered template, so only this tells coverage-on and coverage-off runs apart. */
  requireFileCoverage: boolean;
  /** The lens passes each review got after its primary pass, in slot order; empty for a single pass. The reviewer prompt hash covers only the unrendered templates, so only this tells runs with and without lens passes apart. */
  ensembleLenses: string[];
  /** The model the lens passes ran with, resolved against the reviewer model; absent when there are no lens passes. */
  lensModel?: string;
  /** The turn budget the lens passes ran with, resolved against the reviewer's; absent when there are no lens passes. */
  lensMaxTurns?: number;
  /** The sha256 of the shared lens template `prompts/lens.md`; absent when there are no lens passes. The reviewer prompt hash does not cover it. */
  lensTemplateSha256?: string;
  /** The sha256 of each lens's addendum `prompts/lenses/<lens>.md`, by lens name; absent when there are no lens passes. The reviewer prompt hash covers none of them. */
  lensPromptSha256?: Record<string, string>;
  /** The commit of this repository the run used. */
  commit: string;
  /** True when the run stopped before reviewing every selected case and repeat, or when shard reports are missing from a merged report. */
  truncated: boolean;
  stopReason?: EvalStopReason;
}

export interface EvalReport {
  cases: EvalCaseRun[];
  /** Valid runs only, one report per dataset so datasets are never blended. */
  aggregate: Record<string, DatasetAggregate>;
  noiseFloor: DatasetNoiseFloor[];
  /** How many runs were excluded as invalid. */
  invalidRuns: number;
  meta: EvalReportMeta;
}
