import type { FindingRecord } from "@good-ground-collective/flight-rules/review";
import type { InlinePlacement } from "#src/review/publishing/services/placement/finding-placement.js";
import type { PublishedRecord, Transition } from "#src/review/publishing/models/summary-input/summary-input.js";

/** What one publish pass has written and learned so far; every step of the pass appends to it. */
export interface PublishState {
  published: PublishedRecord[];
  transitions: Transition[];
  problems: string[];
  knownReviews: Set<number>;
  knownComments: Set<number>;
}

/** The pull request head and app identity a pass writes against. */
export interface PostTarget {
  number: number;
  headSha: string;
  botId: number;
}

export interface InlineFinding {
  record: FindingRecord;
  placement: InlinePlacement;
}

/** The review that carries new findings: inline comments plus the findings that only fit the body. */
export interface ReviewSubmission {
  target: PostTarget;
  header: string;
  event: "REQUEST_CHANGES" | "COMMENT";
  inline: InlineFinding[];
  body: FindingRecord[];
}
