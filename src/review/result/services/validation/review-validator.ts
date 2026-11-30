import { reviewContract } from "@good-ground-collective/flight-rules/review";
import type { Review } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { ValidatedReview } from "#src/review/result/models/validated-review/validated-review.js";
import { strictMode } from "#src/review/result/services/strict-mode/strict-mode.js";

const ReviewValidationRequestSchema = z.object({
  output: z.unknown().describe("The reviewer's structured output, not yet parsed."),
  openFindingIds: z.array(z.string()).describe("IDs of the earlier findings the reviewer may still answer."),
  tierA: z.array(z.string()),
  charters: z.array(z.string()),
});
export type ReviewValidationRequest = z.input<typeof ReviewValidationRequestSchema>;

/** Checks a reviewer result against the findings contract and strict mode. */
export interface ReviewValidator {
  /** An output that does not parse as a review throws; every other problem is returned so the pass can end INCOMPLETE. */
  validate(request: ReviewValidationRequest): ValidatedReview;
}

/** Entries for unknown or closed findings are dropped and reported, and the strict-mode coverage rules are applied to what remains. */
export class StrictReviewValidator implements ReviewValidator {
  validate(request: ReviewValidationRequest): ValidatedReview {
    const { output, openFindingIds, tierA, charters } = ReviewValidationRequestSchema.parse(request);
    const candidate = reviewContract.parse(output);
    const open = new Set(openFindingIds);
    const problems: string[] = [];
    for (const entry of candidate.prior_findings.filter((prior) => !open.has(prior.id)))
      problems.push(`the reviewer returned an entry for unknown or closed finding ${entry.id}`);
    const review: Review = { ...candidate, prior_findings: candidate.prior_findings.filter((entry) => open.has(entry.id)) };
    problems.push(...strictMode.problems({ review, tierA, charters }));
    return { review, problems };
  }
}

export const reviewValidator: ReviewValidator = new StrictReviewValidator();
