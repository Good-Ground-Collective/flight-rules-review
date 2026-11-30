import type { FindingRecord, ReviewOutcome } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type { Review } from "#src/pull-request/models/wire/pull-request-wire.js";
import type { InlineFinding, PostTarget, PublishState } from "#src/review/publishing/models/publish-state/publish-state.js";
import type { PublishInput, PublishResult } from "#src/review/publishing/models/publish-input/publish-input.js";
import { reviewBodyChunker } from "#src/review/publishing/services/body-chunks/review-body-chunker.js";
import { GitHubFindingPoster, type FindingPoster } from "#src/review/publishing/services/finding-posting/finding-poster.js";
import { findingPlacement } from "#src/review/publishing/services/placement/finding-placement.js";
import { GitHubRecordUpdater, type RecordUpdater } from "#src/review/publishing/services/record-updates/record-updater.js";
import { threadResolver } from "#src/review/publishing/services/thread-resolution/thread-resolver.js";

/** Writes one review pass to the pull request in the findings contract's order. */
export interface ReviewPublisher {
  /**
   * Persists one pass in contract order: new finding artifacts, then in-place record updates and replies.
   * The caller writes the summary/state next, then applies thread resolutions and the final gate review.
   * A blocking outcome makes the findings review a REQUEST_CHANGES review when enabled.
   */
  publish(input: PublishInput): Promise<PublishResult>;
  /** The app's effective review state: GitHub counts a reviewer's latest non-COMMENTED review. */
  activeChangesRequested(reviews: Review[], botId: number): Review[];
}

const GitHubReviewPublisherPropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
  log: z.custom<(line: string) => void>((value) => typeof value === "function"),
});
export type GitHubReviewPublisherProps = z.input<typeof GitHubReviewPublisherPropsSchema>;

export class GitHubReviewPublisher implements ReviewPublisher {
  private static readonly blocking: ReviewOutcome[] = ["CHANGES_NEEDED", "ESCALATE"];

  private readonly updater: RecordUpdater;
  private readonly poster: FindingPoster;

  constructor(props: GitHubReviewPublisherProps) {
    const { client, repo, log } = GitHubReviewPublisherPropsSchema.parse(props);
    this.updater = new GitHubRecordUpdater({ client, repo });
    this.poster = new GitHubFindingPoster({ client, repo, log });
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    const { snapshot, headSha } = input;
    const target: PostTarget = { number: snapshot.pull.number, headSha, botId: input.botId };
    const state: PublishState = {
      published: [],
      transitions: [],
      problems: [],
      knownReviews: new Set(snapshot.reviews.map((review) => review.id)),
      knownComments: new Set(snapshot.reviewComments.map((comment) => comment.id)),
    };

    await this.updater.apply(input, state);

    const recoveredIds = new Set(input.recovered.map((entry) => entry.record.finding.id));
    const fresh = input.planned.filter((record) => !recoveredIds.has(record.finding.id));
    await this.publishFresh(fresh, input, target, state);

    const resolutions = threadResolver.queuedResolutions(snapshot, input.botId, state.published);
    const missing = fresh.filter((record) => !state.published.some((entry) => entry.record.finding.id === record.finding.id));
    for (const record of missing) state.problems.push(`new finding ${record.finding.id} was not published`);
    return { records: state.published, transitions: state.transitions, problems: state.problems, resolutions };
  }

  activeChangesRequested(reviews: Review[], botId: number): Review[] {
    const mine = reviews.filter((review) => review.user?.id === botId && review.state !== "COMMENTED" && review.state !== "PENDING");
    const latest = mine.at(-1);
    return latest?.state === "CHANGES_REQUESTED" ? mine.filter((review) => review.state === "CHANGES_REQUESTED") : [];
  }

  private async publishFresh(fresh: FindingRecord[], input: PublishInput, target: PostTarget, state: PublishState): Promise<void> {
    const files = findingPlacement.hunkIndex(input.snapshot.files);
    const inline: InlineFinding[] = [];
    const fileLevel: { record: FindingRecord; path: string }[] = [];
    const body: FindingRecord[] = [];
    for (const record of fresh) {
      const placement = findingPlacement.place(record.finding, files);
      if (placement.kind === "inline") inline.push({ record, placement });
      else if (placement.kind === "file") fileLevel.push({ record, path: placement.path });
      else body.push(record);
    }

    for (const { record, path } of fileLevel) if ((await this.poster.postFileLevel(record, path, target, state)) === "failed") body.push(record);

    const blocking = GitHubReviewPublisher.blocking.includes(input.outcome);
    const needsGateReview = blocking && input.requestChanges && this.activeChangesRequested(input.snapshot.reviews, input.botId).length === 0;
    if (inline.length === 0 && body.length === 0 && !needsGateReview) return;

    await this.poster.submitReview(
      {
        target,
        header: this.reviewHeader(fresh.length, blocking, input),
        event: blocking && input.requestChanges ? "REQUEST_CHANGES" : "COMMENT",
        inline,
        body,
      },
      state,
    );
  }

  private reviewHeader(freshCount: number, blocking: boolean, input: PublishInput): string {
    return [
      `**flight-rules review** of \`${reviewBodyChunker.shortSha(input.headSha)}\`: ${freshCount} new finding${freshCount === 1 ? "" : "s"}.`,
      blocking
        ? `This PR has open blocking findings; see the [summary](${input.summaryUrl}) for everything that remains.`
        : `See the [summary](${input.summaryUrl}).`,
    ].join(" ");
  }
}
