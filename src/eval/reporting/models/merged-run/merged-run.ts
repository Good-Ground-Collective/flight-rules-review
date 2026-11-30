import type { EvalReport } from "#src/eval/models/eval-report/eval-report.js";

/** The shards of one sharded evaluation, merged into one report. */
export interface MergedRun {
  report: EvalReport;
  /** How many shards uploaded a report. */
  receivedShards: number;
  /** How many planned shards uploaded none. */
  missingShards: number;
}
