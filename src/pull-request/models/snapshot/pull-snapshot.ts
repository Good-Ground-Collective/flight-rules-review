import type { IssueComment, PullFile, PullRequest, Review, ReviewComment } from "#src/pull-request/models/wire/pull-request-wire.js";

export interface ReviewThread {
  id: string;
  isResolved: boolean;
  resolvedBy: { login: string; databaseId: number | null; type: string } | null;
  rootCommentId: number | null;
}
export interface PullSnapshot {
  pull: PullRequest;
  files: PullFile[];
  issueComments: IssueComment[];
  reviewComments: ReviewComment[];
  reviews: Review[];
  threads: ReviewThread[];
}
