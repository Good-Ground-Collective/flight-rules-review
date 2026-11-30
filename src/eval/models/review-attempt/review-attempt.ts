import type { Review } from "@good-ground-collective/flight-rules/review";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

/**
 * What asking a reviewer about one case produced: a review that can be scored, or the reasons it cannot. An attempt
 * carries `costUsd` when its session reached a result message that reported a cost, and a valid one carries `durationMs`
 * when that message reported a duration. A value that is absent is unknown, never zero, and is not counted.
 */
export type ReviewAttempt =
  | { valid: true; review: Review; costUsd?: number; durationMs?: number }
  | { valid: false; problems: string[]; usageLimit?: UsageLimit; costUsd?: number };
