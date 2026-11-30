import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

/**
 * The ok branch carries what the final result message reported about the session's cost, wall-clock time and turns, when
 * it reported them. A failed branch carries the cost too when the session got as far as a result message.
 */
export type ExecutionResult =
  | { ok: true; output: unknown; totalCostUsd?: number; durationMs?: number; numTurns?: number }
  | { ok: false; reason: string; usageLimit?: UsageLimit; totalCostUsd?: number };
