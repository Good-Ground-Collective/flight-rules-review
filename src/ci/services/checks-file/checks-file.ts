import { z } from "zod";
import type { HeadChecks } from "#src/ci/services/head-checks/head-checks-source.js";

/** `checks.json` as the reviewer reads it: snake_case like the contract's `check_run_id` evidence field. */
const ChecksFileSchema = z
  .object({
    headSha: z.string(),
    fetchedAt: z.string(),
    available: z.boolean(),
    note: z.string(),
    pending: z.number(),
    checkRuns: z.array(
      z.object({
        checkRunId: z.number(),
        name: z.string(),
        app: z.string().nullable(),
        status: z.string(),
        conclusion: z.string().nullable(),
        url: z.string().nullable(),
        completedAt: z.string().nullable(),
      }),
    ),
    commitStatus: z.object({
      state: z.string(),
      statuses: z.array(z.object({ context: z.string(), state: z.string(), description: z.string().nullable(), url: z.string().nullable() })),
    }),
  })
  .transform((file) => ({
    head_sha: file.headSha,
    fetched_at: file.fetchedAt,
    available: file.available,
    note: file.note,
    pending: file.pending,
    check_runs: file.checkRuns.map((run) => ({
      check_run_id: run.checkRunId,
      name: run.name,
      app: run.app,
      status: run.status,
      conclusion: run.conclusion,
      url: run.url,
      completed_at: run.completedAt,
    })),
    commit_status: file.commitStatus,
  }));
export type ChecksFileContent = z.output<typeof ChecksFileSchema>;

/** Builds the reviewer's view of CI on the head. */
export interface ChecksFile {
  /** A load error yields an explicit "unavailable" file instead of stopping the review. */
  build(checks: HeadChecks | Error, sha: string, fetchedAt: string): ChecksFileContent;
  /** CI was deliberately left out of the review; `reason` says why. */
  notCollected(reason: string, sha: string, fetchedAt: string): ChecksFileContent;
}

/**
 * The reviewer's view of CI on the head: what ran, what passed and what is still pending. A missing Checks
 * permission or an API outage leaves CI unverified instead of stopping the review.
 */
export class ReviewerChecksFile implements ChecksFile {
  build(checks: HeadChecks | Error, sha: string, fetchedAt: string): ChecksFileContent {
    return checks instanceof Error ? this.unavailable(checks, sha, fetchedAt) : this.available(checks, sha, fetchedAt);
  }

  notCollected(reason: string, sha: string, fetchedAt: string): ChecksFileContent {
    return this.unverified(`CI results were not collected: ${reason}.`, sha, fetchedAt);
  }

  private unavailable(error: Error, sha: string, fetchedAt: string): ChecksFileContent {
    return this.unverified(`CI state could not be fetched (${error.message}).`, sha, fetchedAt);
  }

  private unverified(cause: string, sha: string, fetchedAt: string): ChecksFileContent {
    return ChecksFileSchema.parse({
      headSha: sha,
      fetchedAt,
      available: false,
      note: `${cause} Treat every CI outcome as unverified.`,
      pending: 0,
      checkRuns: [],
      commitStatus: { state: "unknown", statuses: [] },
    });
  }

  private available(checks: HeadChecks, sha: string, fetchedAt: string): ChecksFileContent {
    return ChecksFileSchema.parse({
      headSha: sha,
      fetchedAt,
      available: true,
      note:
        "Snapshot taken before the review started; CI often runs alongside this review, so pending entries are normal. " +
        "Only a check run with status completed and conclusion success can be cited, as check_run evidence with its check_run_id. " +
        "This review's own jobs are excluded.",
      pending:
        checks.runs.filter((run) => run.status !== "completed").length +
        checks.status.statuses.filter((status) => status.state === "pending").length,
      checkRuns: checks.runs.map((run) => ({
        checkRunId: run.id,
        name: run.name,
        app: run.app,
        status: run.status,
        conclusion: run.conclusion,
        url: run.htmlUrl ?? run.detailsUrl,
        completedAt: run.completedAt,
      })),
      commitStatus: {
        state: checks.status.totalCount > 0 ? checks.status.state : "none",
        statuses: checks.status.statuses.map((status) => ({
          context: status.context,
          state: status.state,
          description: status.description,
          url: status.targetUrl,
        })),
      },
    });
  }
}

export const checksFile: ChecksFile = new ReviewerChecksFile();
