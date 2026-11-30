import type { Review } from "@good-ground-collective/flight-rules/review";

/** A reviewer result cut down to the findings that can still be answered, with what was wrong with it. */
export interface ValidatedReview {
  review: Review;
  problems: string[];
}
