import type { FindingRecord, NewFinding, Review, ReviewOutcome, StoredFinding } from "@good-ground-collective/flight-rules/review";
import type { EnsembleSummary } from "#src/review/publishing/models/summary-input/summary-input.js";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

/** What the reviewer's transcript amounted to once its evidence was checked. */
export interface EvaluatedReview {
  review: Review | undefined;
  /** Every record the evidence-checked plan retains, including new ones. */
  records: FindingRecord[];
  /** New informational findings, which carry no blocking state. */
  added: StoredFinding[];
  /** New findings held back for the follow-up comment: never planned, never counted toward the outcome. */
  deferred: NewFinding[];
  outcome: ReviewOutcome;
  /** Set when the reviewer stopped at a Claude usage limit. */
  usageLimit: UsageLimit | undefined;
  /** Set when lens passes were merged into the review. */
  ensemble: EnsembleSummary | undefined;
  problems: string[];
  /** What the plan set aside without failing the pass, such as references it could not verify on a finding it still closed. */
  notes: string[];
}
