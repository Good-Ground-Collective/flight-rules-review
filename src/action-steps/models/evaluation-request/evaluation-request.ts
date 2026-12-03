import type { UnifiedDiffChanges } from "@good-ground-collective/flight-rules/review";
import type { GatherState } from "#src/action-steps/models/gather-state/gather-state.js";

/** What the post step hands the evaluator: the gather state, the passes' transcripts and the lines changed since the last review. */
export interface EvaluationRequest {
  gathered: GatherState;
  /** Holds `<pass id>.json` for each planned pass, as the workflow's copy steps leave them. */
  transcriptsDir: string;
  /** The lines changed since the last reviewed head, or `undefined` when that head was not trusted. */
  changes: UnifiedDiffChanges | undefined;
}
