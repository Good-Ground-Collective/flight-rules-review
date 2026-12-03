import type { MergeTrace } from "@good-ground-collective/flight-rules/review";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

/**
 * What reading every pass of a review came to. The ok branch's cost and duration are sums over the passes and are
 * present only when every pass reported one; a failed branch carries the cost its passes did report.
 */
export type EnsembleResult =
  | { ok: true; output: unknown; lensCount: number; trace: MergeTrace[]; totalCostUsd?: number; durationMs?: number }
  | { ok: false; problems: string[]; usageLimit?: UsageLimit; totalCostUsd?: number };
