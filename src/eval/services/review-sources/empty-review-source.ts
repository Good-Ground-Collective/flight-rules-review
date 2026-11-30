import type { Review } from "@good-ground-collective/flight-rules/review";
import type { ReviewAttempt } from "#src/eval/models/review-attempt/review-attempt.js";
import type { ReviewSource, ReviewSourceRequest } from "#src/eval/services/review-sources/review-source.js";

/** A reviewer that finds nothing: the floor every real reviewer has to beat. Its review is not put through strict mode. */
export class EmptyReviewSource implements ReviewSource {
  readonly reviewer = "empty";

  async obtain(request: ReviewSourceRequest): Promise<ReviewAttempt> {
    const review: Review = {
      contract_version: 1,
      schema_revision: 1,
      head_sha: request.built.headSha,
      summary: "The empty reviewer reports nothing.",
      outcome: "APPROVED",
      outcome_reason: "The empty reviewer reports no findings.",
      review_complete: true,
      remaining_risk: "Everything: nothing was reviewed.",
      findings: [],
      prior_findings: [],
    };
    return { valid: true, review, costUsd: 0, durationMs: 0 };
  }
}
