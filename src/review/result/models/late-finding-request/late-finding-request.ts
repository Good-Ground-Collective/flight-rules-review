import type { Review, Severity, UnifiedDiffChanges } from "@good-ground-collective/flight-rules/review";

/** A reviewer's validated pass, with what the late-finding gate needs to judge its new findings. */
export interface LateFindingRequest {
  review: Review;
  /** The lines changed since the last reviewed head; undefined when that head is unknown, so nothing is deferred. */
  changes: UnifiedDiffChanges | undefined;
  /** Findings ranking below this severity are deferred when they sit on lines the PR already had. */
  threshold: Severity;
}
