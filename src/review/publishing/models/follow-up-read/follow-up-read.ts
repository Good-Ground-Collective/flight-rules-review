import type { OptionalNitpickBundle } from "@good-ground-collective/flight-rules/review";

/** What the App's follow-up comment on a pull request currently holds. */
export interface FollowUpRead {
  commentId: number | null;
  bundle: OptionalNitpickBundle;
  /** True when the comment exists but its bundle cannot be read; it must not be overwritten. */
  unreadable: boolean;
  problems: string[];
  notes: string[];
}

export type FollowUpSaveResult = { saved: true; commentId: number } | { saved: false; problem: string };
