import type { CheckRun } from "#src/ci/schemas/check-runs/check-run-wire-schemas.js";
import type { HeadChecks } from "#src/ci/services/head-checks/head-checks-source.js";

/** Builds check runs, their GitHub REST payloads and head check snapshots. */
export class CheckRunBuilder {
  wireRun(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: 1,
      name: "ci",
      status: "completed",
      conclusion: "success",
      html_url: "https://github.com/o/r/runs/1",
      details_url: "https://github.com/o/r/actions/runs/11/job/1",
      completed_at: "2026-01-01T00:00:00Z",
      app: { slug: "github-actions" },
      ...overrides,
    };
  }

  run(overrides: Partial<CheckRun> = {}): CheckRun {
    return {
      id: 1,
      name: "ci",
      status: "completed",
      conclusion: "success",
      htmlUrl: "https://github.com/o/r/runs/1",
      detailsUrl: "https://github.com/o/r/actions/runs/11/job/1",
      completedAt: "2026-01-01T00:00:00Z",
      app: "github-actions",
      ...overrides,
    };
  }

  headChecks(runs: CheckRun[], state = "pending", totalCount = 0): HeadChecks {
    return { runs, status: { state, totalCount, statuses: [] } };
  }
}
