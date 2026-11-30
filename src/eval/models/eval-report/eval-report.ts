import type { AggregateReport, CaseScore } from "@good-ground-collective/flight-rules/review/eval";

/**
 * The report is written as JSON for other tools to read, so its keys stay snake_case on the wire.
 * One review of one case at one repeat.
 */
export interface EvalCaseRun {
  dataset: string;
  case_id: string;
  /** The zero-based repeat this review belongs to. */
  run: number;
  reviewer: string;
  /** False when the run could not be scored; such a run has no `score` and is left out of every aggregate. */
  valid: boolean;
  problems: string[];
  usage_limit?: { resets_at?: string; reset_text?: string; limit_type?: string };
  /** The outcome the reviewer proposed. It is not planned against GitHub evidence, so it is not the outcome a live pass would reach. */
  proposed_outcome?: string;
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
  mean_case_sd?: number;
}

export interface EvalReportMeta {
  reviewer: string;
  model: string;
  judge_model: string;
  judge_prompt_sha256: string;
  reviewer_prompt_sha256: string;
  claude_code_version: string;
  /** The commit of this repository the run used. */
  commit: string;
  /** True when the run stopped before reviewing every selected case and repeat. */
  truncated: boolean;
  stop_reason?: "cost-cap" | "usage-limit";
}

export interface EvalReport {
  cases: EvalCaseRun[];
  /** Valid runs only, one report per dataset so datasets are never blended. */
  aggregate: Record<string, AggregateReport>;
  noise_floor: DatasetNoiseFloor[];
  /** How many runs were excluded as invalid. */
  invalid_runs: number;
  meta: EvalReportMeta;
}
