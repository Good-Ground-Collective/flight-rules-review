import type { Review } from "@good-ground-collective/flight-rules/review";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

/**
 * What asking a reviewer about one case produced: a review that can be scored, or the reasons it cannot. An invalid
 * attempt carries `costUsd` when its session reached a result message that reported a cost; a session that timed out
 * with no result message reports none, so its cost is unknown and is not counted.
 */
export type ReviewAttempt =
  | { valid: true; review: Review; costUsd: number; durationMs: number }
  | { valid: false; problems: string[]; usageLimit?: UsageLimit; costUsd?: number };
