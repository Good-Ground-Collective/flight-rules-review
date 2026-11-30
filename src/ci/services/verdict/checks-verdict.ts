import type { CheckRun } from "#src/ci/schemas/check-runs/check-run-wire-schemas.js";
import type { HeadChecks } from "#src/ci/services/head-checks/head-checks-source.js";

/** Judges the CI state of a commit. */
export interface ChecksVerdict {
  /** True for a check run that belongs to this workflow run (the review job itself or its siblings). */
  isOwnRun(run: Pick<CheckRun, "detailsUrl">, runId: string): boolean;
  /** True when every check run and status context on the head has passed. */
  isGreen(checks: HeadChecks): { green: boolean; reason: string };
}

/** Passes a head only when every run concluded successfully, neutrally or skipped, and the combined status agrees. */
export class GitHubChecksVerdict implements ChecksVerdict {
  private static readonly passedConclusions = ["success", "neutral", "skipped"];

  isOwnRun(run: Pick<CheckRun, "detailsUrl">, runId: string): boolean {
    return runId !== "" && (run.detailsUrl?.includes(`/actions/runs/${runId}/`) ?? false);
  }

  isGreen(checks: HeadChecks): { green: boolean; reason: string } {
    const pending = checks.runs.filter((run) => run.status !== "completed");
    if (pending.length > 0) return { green: false, reason: `${pending.map((run) => run.name).join(", ")} still running` };

    const failed = checks.runs.filter((run) => !GitHubChecksVerdict.passedConclusions.includes(run.conclusion ?? ""));
    if (failed.length > 0) return { green: false, reason: `${failed.map((run) => run.name).join(", ")} did not pass` };

    if (checks.status.totalCount > 0 && checks.status.state !== "success")
      return { green: false, reason: `commit status is ${checks.status.state}` };

    return { green: true, reason: "" };
  }
}

export const checksVerdict: ChecksVerdict = new GitHubChecksVerdict();
