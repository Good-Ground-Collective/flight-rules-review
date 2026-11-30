import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

export type ExecutionResult =
  | { ok: true; output: unknown }
  | { ok: false; reason: string; usageLimit?: UsageLimit };
