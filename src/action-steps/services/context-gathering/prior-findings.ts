import type { PriorFindingsFileInput } from "#src/action-steps/schemas/context-files/context-file-schemas.js";
import type { CommenterDirectory } from "#src/action-steps/services/context-gathering/commenter-directory.js";
import type { CommitsSinceReview } from "#src/action-steps/services/context-gathering/commits-since.js";
import type { PullSnapshot } from "#src/pull-request/models/wire/pull-request-wire.js";
import type { RecoveredState } from "#src/review/state/models/recovered-state/recovered-state.js";

export interface PriorFindingsRequest {
  snapshot: PullSnapshot;
  recovered: RecoveredState;
  directory: CommenterDirectory;
  commitsSince: CommitsSinceReview;
}

/** Every earlier finding with its thread state and replies, for the reviewer to reconcile. */
export interface PriorFindings {
  build(request: PriorFindingsRequest): PriorFindingsFileInput;
}

/** Joins each recovered finding record to its review thread and the replies made on it. Body findings have no thread. */
export class ThreadedPriorFindings implements PriorFindings {
  build(request: PriorFindingsRequest): PriorFindingsFileInput {
    const { snapshot, recovered, directory } = request;
    const records = recovered.records.map((entry) => {
      const location = entry.location;
      const rootCommentId = location.kind === "review_comment" ? location.comment_id : undefined;
      const thread = snapshot.threads.find((candidate) => rootCommentId !== undefined && candidate.rootCommentId === rootCommentId);
      const replies =
        rootCommentId === undefined
          ? "body finding: replies are in conversation.json"
          : snapshot.reviewComments
              .filter((comment) => comment.in_reply_to_id === rootCommentId)
              .map((comment) => ({
                commentId: comment.id,
                url: comment.html_url,
                createdAt: comment.created_at,
                author: directory.person(comment.user),
                body: comment.body,
              }));

      return {
        id: entry.record.finding.id,
        status: entry.record.status,
        record: entry.record,
        artifact: { ...location, url: entry.url },
        thread: thread && { threadId: thread.id, resolved: thread.isResolved, resolvedBy: thread.resolvedBy },
        replies,
      };
    });

    return {
      lastReviewedSha: recovered.state?.sha,
      commitsSince: request.commitsSince,
      recoveryNotes: recovered.notes,
      records,
    };
  }
}
