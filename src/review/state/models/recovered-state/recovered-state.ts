import type { FindingRecord, ReviewState } from "@good-ground-collective/flight-rules/review";

export const SUMMARY_MARKER = "<!-- flight-rules-review:summary -->";

export interface LocatedRecord {
  record: FindingRecord;
  location: RecordLocation;
  url: string;
}
export type ActionableEntry = Exclude<ReviewState["records"][number], { status: "informational" }>;
export type RecordLocation = ActionableEntry["location"];
export type InformationalEntry = Extract<ReviewState["records"][number], { status: "informational" }>;

export interface RecoveredState {
  summaryCommentId: number | null;
  state: ReviewState | undefined;
  records: LocatedRecord[];
  informational: InformationalEntry[];
  /** Indexed records whose marker could not be read; carried forward verbatim so no blocker is dropped. */
  unrecovered: ActionableEntry[];
  /** True when an earlier summary exists but its state could not be read; it must not be overwritten. */
  stateUnreadable: boolean;
  problems: string[];
  /** Reconciled differences from a partial earlier post; worth reporting, not blocking. */
  notes: string[];
}
