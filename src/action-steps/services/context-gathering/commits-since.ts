import { z } from "zod";
import type { GitHubClient } from "#src/github/services/client/client.js";

export type CommitsSinceReview = string | { sha: string; message: string }[];

interface CompareResponse {
  status: string;
  commits: { sha: string; commit: { message: string } }[];
}

/** What changed on the pull request since the head the previous pass reviewed. */
export interface CommitsSince {
  /** The commits since the last reviewed head, or a sentence saying why there is no list. */
  describe(lastReviewedSha: string | undefined, headSha: string): Promise<CommitsSinceReview>;
}

const GitHubCommitsSincePropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
});
export type GitHubCommitsSinceProps = z.input<typeof GitHubCommitsSincePropsSchema>;

/** Commits since the last review, read with the GitHub compare API. A force-push shows up as rewritten history. */
export class GitHubCommitsSince implements CommitsSince {
  private readonly props: z.output<typeof GitHubCommitsSincePropsSchema>;

  constructor(props: GitHubCommitsSinceProps) {
    this.props = GitHubCommitsSincePropsSchema.parse(props);
  }

  async describe(lastReviewedSha: string | undefined, headSha: string): Promise<CommitsSinceReview> {
    if (lastReviewedSha === undefined) return "first review of this PR";
    if (lastReviewedSha === headSha) return "no new commits since the last reviewed head";

    try {
      const compare = await this.props.client.get<CompareResponse>(`/repos/${this.props.repo}/compare/${lastReviewedSha}...${headSha}`);
      if (compare.status !== "ahead") return `history was rewritten since ${lastReviewedSha} (compare status ${compare.status})`;
      return compare.commits.map((commit) => ({ sha: commit.sha, message: commit.commit.message.split("\n")[0] ?? "" }));
    } catch {
      return `history was rewritten since ${lastReviewedSha}; that commit is no longer reachable`;
    }
  }
}
