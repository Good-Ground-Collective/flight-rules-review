import type { NewFinding, Review } from "@good-ground-collective/flight-rules/review";

/** A review split into what is posted now and what is held for the follow-up comment. */
export interface LateFindingSplit {
  /** The review without its deferred findings, with its claimed outcome adjusted when deferral removed every blocker. */
  review: Review;
  deferred: NewFinding[];
}
