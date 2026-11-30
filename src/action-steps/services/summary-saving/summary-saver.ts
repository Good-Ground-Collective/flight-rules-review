import { z } from "zod";
import type { GitHubClient } from "#src/github/services/client/client.js";

export type SummarySaveResult = { saved: true } | { saved: false; problem: string };

/** Keeps the pull request's one summary comment, which also carries the review state, up to date. */
export interface SummarySaver {
  save(body: string): Promise<SummarySaveResult>;
}

const GitHubSummarySaverPropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
  prNumber: z.number(),
  summaryCommentId: z
    .number()
    .nullable()
    .describe("The existing summary comment, or null when this is the first pass."),
});
export type GitHubSummarySaverProps = z.input<typeof GitHubSummarySaverPropsSchema>;

/**
 * Edits the existing summary comment, or creates it on the first pass and edits it from then on.
 * `stateRecovery.recover` only offers a readable summary, so an unreadable one is never passed in and is left untouched.
 */
export class GitHubSummarySaver implements SummarySaver {
  private readonly props: z.output<typeof GitHubSummarySaverPropsSchema>;
  private summaryCommentId: number | null;

  constructor(props: GitHubSummarySaverProps) {
    this.props = GitHubSummarySaverPropsSchema.parse(props);
    this.summaryCommentId = this.props.summaryCommentId;
  }

  async save(body: string): Promise<SummarySaveResult> {
    const { client, repo, prNumber } = this.props;
    try {
      if (this.summaryCommentId !== null) await client.write("PATCH", `/repos/${repo}/issues/comments/${this.summaryCommentId}`, { body });
      else this.summaryCommentId = (await client.write<{ id: number }>("POST", `/repos/${repo}/issues/${prNumber}/comments`, { body })).id;
      return { saved: true };
    } catch (error) {
      return { saved: false, problem: `could not save the summary and state: ${(error as Error).message}` };
    }
  }
}
