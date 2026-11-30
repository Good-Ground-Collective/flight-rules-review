import type { NewFinding } from "@good-ground-collective/flight-rules/review";

/** The part of a review finding the judge reads: where it points and what it says. */
export type JudgedFinding = Pick<NewFinding, "path" | "start_line" | "line" | "subject" | "discussion" | "details">;
