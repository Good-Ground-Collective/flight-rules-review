import type { ConversationFileInput } from "#src/action-steps/schemas/context-files/context-file-schemas.js";
import type { CommenterDirectory } from "#src/action-steps/services/context-gathering/commenter-directory.js";
import type { PullSnapshot } from "#src/pull-request/models/snapshot/pull-snapshot.js";
import type { IssueComment } from "#src/pull-request/models/wire/pull-request-wire.js";
import { FOLLOW_UP_MARKER } from "#src/review/publishing/models/follow-up-marker/follow-up-marker.js";

export interface ConversationRequest {
  snapshot: PullSnapshot;
  directory: CommenterDirectory;
  botId: number;
  summaryCommentId: number | null;
}

/** What the reviewer is shown of the pull request's conversation. */
export interface ConversationEntries {
  /** The pull request's comments and reviews without the action's own: its summary comment, its follow-up comment and its reviews. */
  build(request: ConversationRequest): ConversationFileInput;
}

/** Conversation entries with each author resolved through the commenter directory. */
export class ThreadedConversationEntries implements ConversationEntries {
  build(request: ConversationRequest): ConversationFileInput {
    const { snapshot, directory, botId, summaryCommentId } = request;
    return {
      issueComments: snapshot.issueComments
        .filter((comment) => comment.id !== summaryCommentId && !this.isFollowUpComment(comment, botId))
        .map((comment) => ({
          commentId: comment.id,
          url: comment.html_url,
          createdAt: comment.created_at,
          author: directory.person(comment.user),
          body: comment.body,
        })),
      reviews: snapshot.reviews
        .filter((review) => review.user?.id !== botId && review.body)
        .map((review) => ({ reviewId: review.id, state: review.state, url: review.html_url, author: directory.person(review.user), body: review.body })),
    };
  }

  private isFollowUpComment(comment: IssueComment, botId: number): boolean {
    return comment.user?.id === botId && (comment.body ?? "").trimStart().startsWith(FOLLOW_UP_MARKER);
  }
}
