import { z } from "zod";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type {
  IssueComment,
  PullFile,
  PullRequest,
  PullSnapshot,
  Review,
  ReviewComment,
  ReviewThread,
} from "#src/pull-request/models/wire/pull-request-wire.js";

interface ThreadsPage {
  repository: {
    pullRequest: {
      reviewThreads: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: {
          id: string;
          isResolved: boolean;
          resolvedBy: { login: string; databaseId: number | null; __typename: string } | null;
          comments: { nodes: { databaseId: number | null }[] };
        }[];
      };
    };
  };
}

/** Reads a pull request and everything reviewers and bots have said on it. */
export interface PullSnapshotSource {
  pull(number: number): Promise<PullRequest>;
  snapshot(number: number): Promise<PullSnapshot>;
}

const GitHubPullSnapshotSourcePropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z
    .string()
    .regex(/^[^/]+\/[^/]+$/)
    .describe("The repository as owner/name.")
    .transform((full) => {
      const [owner = "", name = ""] = full.split("/");
      return { full, owner, name };
    }),
});
export type GitHubPullSnapshotSourceProps = z.input<typeof GitHubPullSnapshotSourcePropsSchema>;

/** The pull request source backed by GitHub REST and GraphQL. */
export class GitHubPullSnapshotSource implements PullSnapshotSource {
  private static readonly threadsQuery = `query($owner:String!,$name:String!,$number:Int!,$cursor:String){
  repository(owner:$owner,name:$name){pullRequest(number:$number){reviewThreads(first:100,after:$cursor){
    pageInfo{hasNextPage endCursor}
    nodes{id isResolved resolvedBy{login databaseId __typename}
      comments(first:1){nodes{databaseId}}}}}}}`;

  private readonly props: z.output<typeof GitHubPullSnapshotSourcePropsSchema>;

  constructor(props: GitHubPullSnapshotSourceProps) {
    this.props = GitHubPullSnapshotSourcePropsSchema.parse(props);
  }

  async pull(number: number): Promise<PullRequest> {
    return this.props.client.get<PullRequest>(`/repos/${this.props.repo.full}/pulls/${number}`);
  }

  async snapshot(number: number): Promise<PullSnapshot> {
    const { client, repo } = this.props;
    const [pull, files, issueComments, reviewComments, reviews, threads] = await Promise.all([
      this.pull(number),
      client.paginate<PullFile>(`/repos/${repo.full}/pulls/${number}/files`),
      client.paginate<IssueComment>(`/repos/${repo.full}/issues/${number}/comments`),
      client.paginate<ReviewComment>(`/repos/${repo.full}/pulls/${number}/comments`),
      client.paginate<Review>(`/repos/${repo.full}/pulls/${number}/reviews`),
      this.threads(number),
    ]);
    return { pull, files, issueComments, reviewComments, reviews, threads };
  }

  private async threads(number: number): Promise<ReviewThread[]> {
    const { client, repo } = this.props;
    const threads: ReviewThread[] = [];
    let cursor: string | null = null;
    do {
      const page: ThreadsPage = await client.graphql<ThreadsPage>(GitHubPullSnapshotSource.threadsQuery, {
        owner: repo.owner,
        name: repo.name,
        number,
        cursor,
      });
      const connection = page.repository.pullRequest.reviewThreads;
      for (const node of connection.nodes)
        threads.push({
          id: node.id,
          isResolved: node.isResolved,
          resolvedBy: node.resolvedBy && {
            login: node.resolvedBy.login,
            databaseId: node.resolvedBy.databaseId,
            type: node.resolvedBy.__typename,
          },
          rootCommentId: node.comments.nodes[0]?.databaseId ?? null,
        });
      cursor = connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null;
    } while (cursor !== null);
    return threads;
  }
}
