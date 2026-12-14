import type { OptionalNitpickBundle } from "@good-ground-collective/flight-rules/review";

/** The follow-up bundle once deferred findings are merged into what the comment already holds. */
export interface FollowUpMerge {
  bundle: OptionalNitpickBundle;
  /** False when the merged bundle equals the existing one, so the comment needs no write. */
  changed: boolean;
  /** Fingerprints of the findings that were offered for merging. */
  fingerprints: string[];
}
