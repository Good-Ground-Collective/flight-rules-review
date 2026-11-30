import { z } from "zod";
import type { HeadChecksSource } from "#src/ci/services/head-checks/head-checks-source.js";
import { checksVerdict } from "#src/ci/services/verdict/checks-verdict.js";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type { Review } from "#src/pull-request/models/wire/pull-request-wire.js";
import type { PullSnapshotSource } from "#src/pull-request/services/snapshot/pull-snapshot-source.js";
import type { ReviewPublisher } from "#src/review/publishing/services/publisher/review-publisher.js";

/** The last write of a pass: approves the pull request, or dismisses the app's earlier change request. */
export interface FinalGateReview {
  /** Returns the problems that kept the gate review from landing; an empty list means it did. */
  submit(reviews: Review[]): Promise<string[]>;
}

const GitHubFinalGateReviewPropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
  prNumber: z.number(),
  headSha: z.string(),
  botId: z.number(),
  approve: z.boolean().describe("Submit an APPROVE review instead of only dismissing the change request."),
  pulls: z.custom<PullSnapshotSource>((value) => typeof value === "object" && value !== null),
  checks: z.custom<HeadChecksSource>((value) => typeof value === "object" && value !== null),
  publisher: z.custom<ReviewPublisher>((value) => typeof value === "object" && value !== null),
  log: z.custom<(line: string) => void>((value) => typeof value === "function"),
});
export type GitHubFinalGateReviewProps = z.input<typeof GitHubFinalGateReviewPropsSchema>;

/** Approves only when CI is green; otherwise dismisses the change request. Nothing is written when the head moved. */
export class GitHubFinalGateReview implements FinalGateReview {
  private readonly props: z.output<typeof GitHubFinalGateReviewPropsSchema>;

  constructor(props: GitHubFinalGateReviewProps) {
    this.props = GitHubFinalGateReviewPropsSchema.parse(props);
  }

  async submit(reviews: Review[]): Promise<string[]> {
    const { pulls, prNumber, headSha } = this.props;
    const latest = await pulls.pull(prNumber);
    if (latest.head.sha !== headSha) return ["the PR head moved before the final gate review"];

    try {
      if (await this.approvalAllowed()) await this.approve();
      else await this.dismissChangeRequests(reviews);
      return [];
    } catch (error) {
      return [`could not submit the final gate review: ${(error as Error).message}`];
    }
  }

  private async approvalAllowed(): Promise<boolean> {
    if (!this.props.approve) return false;
    const ci = checksVerdict.isGreen(await this.props.checks.load(this.props.headSha));
    if (!ci.green) this.props.log(`::notice::approval withheld until CI is green (${ci.reason}); dismissing the change request instead`);
    return ci.green;
  }

  private async approve(): Promise<void> {
    const { client, repo, prNumber, headSha } = this.props;
    await client.write("POST", `/repos/${repo}/pulls/${prNumber}/reviews`, {
      commit_id: headSha,
      event: "APPROVE",
      body: `**flight-rules review** of \`${headSha.slice(0, 7)}\`: nothing blocking is open.`,
    });
  }

  private async dismissChangeRequests(reviews: Review[]): Promise<void> {
    const { client, repo, prNumber, headSha, botId, publisher } = this.props;
    for (const stale of publisher.activeChangesRequested(reviews, botId))
      await client.write("PUT", `/repos/${repo}/pulls/${prNumber}/reviews/${stale.id}/dismissals`, {
        message: `Resolved at ${headSha.slice(0, 7)}: nothing blocking is open.`,
        event: "DISMISS",
      });
  }
}
