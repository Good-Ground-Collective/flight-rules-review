import type { ReviewOutcome } from "@good-ground-collective/flight-rules/review";
import type { FailOn } from "#src/config/schemas/action-inputs/action-input-schemas.js";

/** Decides the review job's exit status, which a ruleset can require as a status check. */
export interface ReviewGate {
  exitCode(outcome: ReviewOutcome, failOn: FailOn): number;
}

export class OutcomeReviewGate implements ReviewGate {
  exitCode(outcome: ReviewOutcome, failOn: FailOn): number {
    if (failOn === "never") return 0;
    if (failOn === "incomplete") return outcome === "INCOMPLETE" ? 1 : 0;
    if (outcome !== "APPROVED") {
      console.log(`::error::flight-rules review outcome is ${outcome}`);
      return 1;
    }
    return 0;
  }
}

export const reviewGate: ReviewGate = new OutcomeReviewGate();
