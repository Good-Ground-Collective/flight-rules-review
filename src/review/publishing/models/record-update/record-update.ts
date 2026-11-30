import type { FindingRecord, PriorFinding } from "@good-ground-collective/flight-rules/review";
import type { PullSnapshot } from "#src/pull-request/models/snapshot/pull-snapshot.js";
import type { LocatedRecord } from "#src/review/state/models/recovered-state/recovered-state.js";

/** One already-published record paired with its planned next form and the reply it earns. */
export interface RecordUpdate {
  prior: LocatedRecord;
  next: FindingRecord;
  changed: boolean;
  reply: string | null;
  reason: string;
}

export interface RecordUpdateInput {
  snapshot: PullSnapshot;
  headSha: string;
  recovered: LocatedRecord[];
  planned: FindingRecord[];
  priorEntries: PriorFinding[];
}
