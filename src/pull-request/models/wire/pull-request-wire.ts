export interface GitHubUser {
  id: number;
  login: string;
  type: string;
}
export interface PullFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
  previous_filename?: string;
}
export interface IssueComment {
  id: number;
  body: string | null;
  user: GitHubUser | null;
  html_url: string;
  created_at: string;
  updated_at: string;
}
export interface ReviewComment extends IssueComment {
  path: string;
  line: number | null;
  in_reply_to_id?: number;
  pull_request_review_id: number | null;
}
export interface Review {
  id: number;
  body: string | null;
  user: GitHubUser | null;
  state: string;
  html_url: string;
  commit_id: string | null;
  submitted_at?: string;
}
export interface ReviewThread {
  id: string;
  isResolved: boolean;
  resolvedBy: { login: string; databaseId: number | null; type: string } | null;
  rootCommentId: number | null;
}
export interface PullRequest {
  number: number;
  title: string;
  body: string | null;
  state: string;
  draft: boolean;
  user: GitHubUser;
  head: { sha: string; ref: string; repo: { full_name: string } | null };
  base: { sha: string; ref: string; repo: { full_name: string; default_branch: string } };
  labels: { name: string }[];
  html_url: string;
  additions: number;
  deletions: number;
  changed_files: number;
}
export interface PullSnapshot {
  pull: PullRequest;
  files: PullFile[];
  issueComments: IssueComment[];
  reviewComments: ReviewComment[];
  reviews: Review[];
  threads: ReviewThread[];
}
