import type { FindingRecord, ReviewOutcome } from "@good-ground-collective/flight-rules/review";
import type { ActionableEntry, InformationalEntry, RecordLocation } from "#src/review/state/models/recovered-state/recovered-state.js";
import type { FlightRulesExtension } from "@good-ground-collective/flight-rules/review";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

export interface PublishedRecord {
  record: FindingRecord;
  location: RecordLocation;
  url: string;
}

export interface Transition {
  id: string;
  from: FindingRecord["status"];
  to: FindingRecord["status"];
  updated: boolean;
  reason: string;
}

export interface StateIndexInput {
  headSha: string;
  outcome: ReviewOutcome;
  records: PublishedRecord[];
  informational: InformationalEntry[];
  /** Index entries whose records could not be recovered; kept in the state as they were. */
  unrecovered?: ActionableEntry[];
}

export interface SummaryInput extends StateIndexInput {
  reviewSummary?: string;
  outcomeReason?: string;
  remainingRisk?: string;
  problems: string[];
  notes: string[];
  transitions: Transition[];
  coverage?: FlightRulesExtension;
  /** Whether the reviewer was asked for file coverage; the summary lists files only then. */
  requireFileCoverage: boolean;
  trustedRef?: string;
  runUrl?: string;
  model?: string;
  /** Set when the reviewer stopped at a Claude usage limit; the INCOMPLETE alert then explains the reset and rerun. */
  usageLimit?: UsageLimit;
}
