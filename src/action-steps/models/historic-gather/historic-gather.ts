import type { PassPlan } from "#src/action-steps/schemas/pass-plan/pass-plan-schema.js";

/** What gathering a recorded head and base produced: where the reviewer reads, and what it is told. */
export interface HistoricGather {
  headSha: string;
  baseSha: string;
  mergeBase: string;
  trustedRef: string;
  contextDir: string;
  /** The review passes, primary first, each with its prompt written under the gather's output directory. Empty when the change is too large to review. */
  passes: PassPlan;
  schema: Record<string, unknown>;
  charters: string[];
  tierA: string[];
  /** Whether the reviewer was asked for file coverage; the run is validated against exactly this. */
  requireFileCoverage: boolean;
  /** The files the recorded change leaves at its head. */
  changedPaths: string[];
  changedLines: number;
  /** Set when the change is too large to review; the context directory is then empty and no reviewer should run. */
  incompleteReason: string;
}
