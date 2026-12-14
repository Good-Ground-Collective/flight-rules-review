import { OptionalNitpicks, LateFindingGate } from "@good-ground-collective/flight-rules/review";
import type { OptionalNitpickBundle, NewFinding, Review } from "@good-ground-collective/flight-rules/review";
import { isDeepStrictEqual } from "node:util";
import type { FollowUpMerge } from "#src/review/result/models/follow-up-merge/follow-up-merge.js";
import type { LateFindingRequest } from "#src/review/result/models/late-finding-request/late-finding-request.js";
import type { LateFindingSplit } from "#src/review/result/models/late-finding-split/late-finding-split.js";

/** Holds back findings on code the PR already had, so a later pass does not block over what an earlier pass accepted. */
export interface LateFindings {
  /**
   * Removes deferred findings from the review. When that removes every blocking finding and the reviewer claimed
   * CHANGES_NEEDED or ESCALATE, the claim becomes APPROVED so the planner derives the outcome from what remains.
   * A claimed ESCALATE whose deferred blocker was the only blocking `decide` becomes CHANGES_NEEDED when other blockers survive.
   * A review with nothing deferred is returned unchanged.
   */
  split(request: LateFindingRequest): LateFindingSplit;
  /** Merges deferred findings into the bundle the follow-up comment holds and reports whether that changed it. */
  merge(existing: OptionalNitpickBundle, deferred: NewFinding[]): FollowUpMerge;
}

/** Defers findings with the flight-rules late-finding gate and merges them with the follow-up bundle codec. */
export class GateLateFindings implements LateFindings {
  private readonly gate = new LateFindingGate();
  private readonly bundles = new OptionalNitpicks();

  split(request: LateFindingRequest): LateFindingSplit {
    const { review, changes, threshold } = request;
    const kept: NewFinding[] = [];
    const deferred: NewFinding[] = [];
    for (const finding of review.findings) {
      if (this.gate.classify(finding, { changes, threshold }) === "defer") deferred.push(finding);
      else kept.push(finding);
    }
    if (deferred.length === 0) return { review, deferred };

    return { review: { ...review, findings: kept, outcome: this.claimAfterDeferral(review, kept, deferred) }, deferred };
  }

  merge(existing: OptionalNitpickBundle, deferred: NewFinding[]): FollowUpMerge {
    const bundle = this.bundles.merge(existing, deferred.map((finding) => this.bundles.entry(finding)));
    return {
      bundle,
      changed: !isDeepStrictEqual(bundle, existing),
      fingerprints: deferred.map((finding) => this.bundles.fingerprint(finding)),
    };
  }

  private claimAfterDeferral(review: Review, kept: NewFinding[], deferred: NewFinding[]): Review["outcome"] {
    const claimsBlocked = review.outcome === "CHANGES_NEEDED" || review.outcome === "ESCALATE";
    if (!claimsBlocked || !deferred.some((finding) => finding.blocking)) return review.outcome;

    const survivingBlockers = kept.filter((finding) => finding.blocking);
    if (survivingBlockers.length === 0) return "APPROVED";
    if (review.outcome === "ESCALATE" && !survivingBlockers.some((finding) => "type" in finding && finding.type === "decide")) return "CHANGES_NEEDED";
    return review.outcome;
  }
}

export const lateFindings: LateFindings = new GateLateFindings();
