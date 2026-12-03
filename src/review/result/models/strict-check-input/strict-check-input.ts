export interface StrictCheckInput {
  review: { review_complete: boolean; incomplete_reason?: string; extensions?: Record<string, unknown> };
  tierA: string[];
  charters: string[];
}

export interface FileCoverageInput {
  review: StrictCheckInput["review"];
  /** The files the change leaves at its head: renamed files under their new path, removed files left out. */
  changedPaths: string[];
}

export interface ReviewerSchemaInput {
  /** The directory holding the flight-rules contracts. */
  kitHome: string;
  /** Whether `extensions.flight_rules.coverage` is required in the reviewer's output. */
  requireFileCoverage: boolean;
}
