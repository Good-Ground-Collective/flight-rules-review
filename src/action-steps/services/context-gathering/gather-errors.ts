import { z } from "zod";

const ManualReviewRefusedErrorPropsSchema = z.object({ login: z.string(), permission: z.string() });
export type ManualReviewRefusedErrorProps = z.input<typeof ManualReviewRefusedErrorPropsSchema>;

/** A manual review was requested by someone without write access to the repository. */
export class ManualReviewRefusedError extends Error {
  constructor(props: ManualReviewRefusedErrorProps) {
    const { login, permission } = ManualReviewRefusedErrorPropsSchema.parse(props);
    super(`@${login} lacks write access (${permission}); refusing a manual review`);
    this.name = "ManualReviewRefusedError";
  }
}

const WorkspaceHeadMismatchErrorPropsSchema = z.object({ headSha: z.string() });
export type WorkspaceHeadMismatchErrorProps = z.input<typeof WorkspaceHeadMismatchErrorPropsSchema>;

/** The workspace is not checked out at the head the pull request is reviewed at. */
export class WorkspaceHeadMismatchError extends Error {
  constructor(props: WorkspaceHeadMismatchErrorProps) {
    const { headSha } = WorkspaceHeadMismatchErrorPropsSchema.parse(props);
    super(`workspace is not checked out at the PR head ${headSha}`);
    this.name = "WorkspaceHeadMismatchError";
  }
}

const MissingCommitErrorPropsSchema = z.object({ sha: z.string() });
export type MissingCommitErrorProps = z.input<typeof MissingCommitErrorPropsSchema>;

/** The checkout is too shallow to contain a commit the review needs. */
export class MissingCommitError extends Error {
  constructor(props: MissingCommitErrorProps) {
    const { sha } = MissingCommitErrorPropsSchema.parse(props);
    super(`commit ${sha} is missing from the checkout; check out with fetch-depth: 0`);
    this.name = "MissingCommitError";
  }
}
