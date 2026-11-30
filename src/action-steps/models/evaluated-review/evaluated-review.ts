import type { FindingRecord, Review, ReviewOutcome, StoredFinding } from "@good-ground-collective/flight-rules/review";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

/** What the reviewer's transcript amounted to once its evidence was checked. */
export interface EvaluatedReview {
  review: Review | undefined;
  /** Every record the evidence-checked plan retains, including new ones. */
  records: FindingRecord[];
  /** New informational findings, which carry no blocking state. */
  added: StoredFinding[];
  outcome: ReviewOutcome;
  /** Set when the reviewer stopped at a Claude usage limit. */
  usageLimit: UsageLimit | undefined;
  problems: string[];
}
