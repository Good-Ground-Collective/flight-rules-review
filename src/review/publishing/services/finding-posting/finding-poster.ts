import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import type { FindingRecord } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import { GitHubError } from "#src/github/services/client/client-errors.js";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type { Review, ReviewComment } from "#src/pull-request/models/wire/pull-request-wire.js";
import type { ChunkAttempt } from "#src/review/publishing/models/chunk-attempt/chunk-attempt.js";
import type { FileLevelOutcome } from "#src/review/publishing/models/file-level-outcome/file-level-outcome.js";
import type { InlinePlacement } from "#src/review/publishing/models/placement/placement.js";
import type { InlineFinding, PostTarget, PublishState, ReviewSubmission } from "#src/review/publishing/models/publish-state/publish-state.js";
import { reviewBodyChunker } from "#src/review/publishing/services/body-chunks/review-body-chunker.js";
import { threadResolver } from "#src/review/publishing/services/thread-resolution/thread-resolver.js";
import type { RecordLocation } from "#src/review/state/models/recovered-state/recovered-state.js";

/** Publishes findings that no earlier pass posted: file-level comments and the review that holds the rest. */
export interface FindingPoster {
  /** A `failed` outcome means the caller moves the finding to the review body. */
  postFileLevel(record: FindingRecord, path: string, target: PostTarget, state: PublishState): Promise<FileLevelOutcome>;
  /** Only a rejected first chunk (nothing posted, confirmed by a lookup) is retried, with inline findings demoted. */
  submitReview(submission: ReviewSubmission, state: PublishState): Promise<void>;
}

const GitHubFindingPosterPropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
  log: z.custom<(line: string) => void>((value) => typeof value === "function"),
});
export type GitHubFindingPosterProps = z.input<typeof GitHubFindingPosterPropsSchema>;

export class GitHubFindingPoster implements FindingPoster {
  private readonly codec = new JsonReviewCodec();
  private readonly props: z.output<typeof GitHubFindingPosterPropsSchema>;

  constructor(props: GitHubFindingPosterProps) {
    this.props = GitHubFindingPosterPropsSchema.parse(props);
  }

  async postFileLevel(record: FindingRecord, path: string, target: PostTarget, state: PublishState): Promise<FileLevelOutcome> {
    const { client, repo, log } = this.props;
    let comment: ReviewComment | undefined;
    try {
      comment = await client.write<ReviewComment>("POST", `/repos/${repo}/pulls/${target.number}/comments`, {
        body: this.codec.render(record),
        commit_id: target.headSha,
        path,
        subject_type: "file",
      });
    } catch (error) {
      const found = await this.findCreatedComment(record, target, state);
      if (found === null) return "unknown";
      if (found === undefined) {
        log(`file-level comment for ${record.finding.id} failed, moving it to the review body: ${(error as Error).message}`);
        return "failed";
      }
      log(`file-level comment for ${record.finding.id} reported an error but was created: ${(error as Error).message}`);
      comment = found;
    }

    state.knownComments.add(comment.id);
    state.published.push({ record, location: { kind: "review_comment", comment_id: comment.id }, url: comment.html_url });
    return "posted";
  }

  async submitReview(submission: ReviewSubmission, state: PublishState): Promise<void> {
    const { inline, body } = submission;
    let attempt = await this.postChunks(inline, body, submission, state);

    if (
      attempt.failed === 0 &&
      attempt.unknown !== true &&
      inline.length > 0 &&
      attempt.error instanceof GitHubError &&
      attempt.error.status === 422
    ) {
      this.props.log(`inline review rejected (${attempt.error.detail}); retrying with file-level placement`);
      const demoted: FindingRecord[] = [...body];
      for (const { record, placement } of inline)
        if ((await this.postFileLevel(record, placement.path, submission.target, state)) === "failed") demoted.push(record);
      attempt = await this.postChunks([], demoted, submission, state);
    }

    if (attempt.failed >= 0) state.problems.push(`could not submit the findings review: ${(attempt.error as Error).message}`);
  }

  /** Posts chunks in order and stops at the first failure, so nothing already posted is replayed. */
  private async postChunks(comments: InlineFinding[], bodyRecords: FindingRecord[], submission: ReviewSubmission, state: PublishState): Promise<ChunkAttempt> {
    const { client, repo, log } = this.props;
    const { target, header } = submission;
    const chunks = reviewBodyChunker.chunkBodies(header, bodyRecords.map((record) => this.codec.render(record)));
    if (chunks.length === 0) chunks.push(header);

    for (const [position, chunk] of chunks.entries()) {
      let review: Review;
      try {
        review = await client.write<Review>("POST", `/repos/${repo}/pulls/${target.number}/reviews`, {
          commit_id: target.headSha,
          event: position === chunks.length - 1 ? submission.event : "COMMENT",
          body: chunk,
          comments: position === 0 ? comments.map(({ record, placement }) => this.inlineComment(placement, this.codec.render(record))) : [],
        });
      } catch (error) {
        const found = await this.findCreatedReview(chunk, target, state);
        if (found === null || found === undefined) return { failed: position, error, unknown: found === null };
        log(`review ${found.id} was created although GitHub reported an error: ${(error as Error).message}`);
        review = found;
      }

      state.knownReviews.add(review.id);
      for (const record of bodyRecords)
        if (chunk.includes(`"id":"${record.finding.id}"`)) this.index(state, record, { kind: "review_body", review_id: review.id }, review.html_url);
      if (position === 0 && comments.length > 0) await this.indexInlineComments(comments, review, target, state);
    }
    return { failed: -1 };
  }

  private async indexInlineComments(comments: InlineFinding[], review: Review, target: PostTarget, state: PublishState): Promise<void> {
    const { client, repo } = this.props;
    const posted = client.dryRun
      ? comments.map(({ record }, offset) => ({ id: review.id + offset + 1, body: this.codec.render(record), html_url: review.html_url }))
      : await client.paginate<ReviewComment>(`/repos/${repo}/pulls/${target.number}/reviews/${review.id}/comments`);
    for (const comment of posted) {
      const record = this.codec.parseFinding(comment.body ?? "");
      const match = record && comments.find((candidate) => candidate.record.finding.id === record.finding.id);
      if (match) this.index(state, match.record, { kind: "review_comment", comment_id: comment.id }, comment.html_url);
    }
  }

  private index(state: PublishState, record: FindingRecord, location: RecordLocation, url: string): void {
    if (!state.published.some((entry) => entry.record.finding.id === record.finding.id)) state.published.push({ record, location, url });
  }

  private findCreatedReview(body: string, target: PostTarget, state: PublishState): Promise<Review | undefined | null> {
    return this.findCreated<Review>(
      "review",
      `/repos/${this.props.repo}/pulls/${target.number}/reviews`,
      (review) =>
        !state.knownReviews.has(review.id) &&
        review.user?.id === target.botId &&
        review.commit_id === target.headSha &&
        (review.body ?? "").trim() === body.trim(),
    );
  }

  private findCreatedComment(record: FindingRecord, target: PostTarget, state: PublishState): Promise<ReviewComment | undefined | null> {
    return this.findCreated<ReviewComment>(
      "comment",
      `/repos/${this.props.repo}/pulls/${target.number}/comments`,
      (comment) =>
        !state.knownComments.has(comment.id) &&
        comment.user?.id === target.botId &&
        comment.in_reply_to_id === undefined &&
        threadResolver.markerId(comment.body) === record.finding.id,
    );
  }

  /**
   * GitHub can answer a write with an error (a 422 "An internal error occurred, please try again", or a
   * 5xx) after it created the review or comment, and reposting would publish the finding twice. Finds such
   * an artifact; `null` means the lookup itself failed, so nothing may be reposted.
   */
  private async findCreated<T>(what: string, path: string, match: (item: T) => boolean): Promise<T | undefined | null> {
    const { client, log } = this.props;
    if (client.dryRun) return undefined;
    try {
      return (await client.paginate<T>(path)).find(match);
    } catch (error) {
      log(`could not check whether the failed ${what} was created: ${(error as Error).message}`);
      return null;
    }
  }

  private inlineComment(placement: InlinePlacement, body: string): Record<string, unknown> {
    return {
      path: placement.path,
      line: placement.line,
      side: "RIGHT",
      ...(placement.startLine !== undefined ? { start_line: placement.startLine, start_side: "RIGHT" } : {}),
      body,
    };
  }
}
