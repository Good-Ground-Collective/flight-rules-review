import { z } from "zod";
import {
  CheckRunPageWireSchema,
  CombinedStatusWireSchema,
  type CheckRun,
  type CombinedStatus,
} from "#src/ci/schemas/check-runs/check-run-wire-schemas.js";
import { checksVerdict } from "#src/ci/services/verdict/checks-verdict.js";
import type { GitHubClient } from "#src/github/services/client/client.js";

export interface HeadChecks {
  /** Check runs on the head, without this workflow run's own jobs. */
  runs: CheckRun[];
  /** Combined commit status; `totalCount` 0 means no status contexts are reported. */
  status: CombinedStatus;
}

/** The CI state of a commit. */
export interface HeadChecksSource {
  load(sha: string): Promise<HeadChecks>;
}

const GitHubHeadChecksSourcePropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().regex(/^[^/]+\/[^/]+$/).describe("The repository as owner/name."),
  runId: z.string().default("").describe("This workflow run's id; its own jobs are left out. Empty keeps every run."),
});
export type GitHubHeadChecksSourceProps = z.input<typeof GitHubHeadChecksSourcePropsSchema>;

/** Every check run (all pages) and the combined commit status on a commit, read from the GitHub API. */
export class GitHubHeadChecksSource implements HeadChecksSource {
  private readonly props: z.output<typeof GitHubHeadChecksSourcePropsSchema>;

  constructor(props: GitHubHeadChecksSourceProps) {
    this.props = GitHubHeadChecksSourcePropsSchema.parse(props);
  }

  async load(sha: string): Promise<HeadChecks> {
    const { client, repo, runId } = this.props;

    const runs: CheckRun[] = [];
    for (let page = 1; ; page++) {
      const { totalCount, checkRuns } = CheckRunPageWireSchema.parse(
        await client.get(`/repos/${repo}/commits/${sha}/check-runs?per_page=100&page=${page}`),
      );
      runs.push(...checkRuns);
      if (checkRuns.length === 0 || runs.length >= totalCount) break;
    }

    const status = CombinedStatusWireSchema.parse(await client.get(`/repos/${repo}/commits/${sha}/status?per_page=100`));

    return { runs: runs.filter((run) => !checksVerdict.isOwnRun(run, runId)), status };
  }
}
