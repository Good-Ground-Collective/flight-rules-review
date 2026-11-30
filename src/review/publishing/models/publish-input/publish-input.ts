import type { FindingRecord, PriorFinding, ReviewOutcome } from "@good-ground-collective/flight-rules/review";
import type { PullSnapshot } from "#src/pull-request/models/snapshot/pull-snapshot.js";
import type { LocatedRecord } from "#src/review/state/models/recovered-state/recovered-state.js";
import type { PublishedRecord, Transition } from "#src/review/publishing/models/summary-input/summary-input.js";

export interface PublishInput {
  snapshot: PullSnapshot;
  headSha: string;
  botId: number;
  /** Records recovered from GitHub before this pass. */
  recovered: LocatedRecord[];
  /** Every record the evidence-checked plan retains, including new ones. */
  planned: FindingRecord[];
  priorEntries: PriorFinding[];
  outcome: ReviewOutcome;
  requestChanges: boolean;
  summaryUrl: string;
}

export interface PublishResult {
  records: PublishedRecord[];
  transitions: Transition[];
  problems: string[];
  /** Thread resolutions to apply only after the summary/state is persisted. */
  resolutions: string[];
}
