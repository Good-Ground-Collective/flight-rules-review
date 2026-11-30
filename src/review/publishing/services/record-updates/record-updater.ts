import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import type { FindingRecord, PriorFinding } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type { PullSnapshot } from "#src/pull-request/models/wire/pull-request-wire.js";
import type { PublishState } from "#src/review/publishing/models/publish-state/publish-state.js";
import { reviewBodyChunker } from "#src/review/publishing/services/body-chunks/review-body-chunker.js";
import type { LocatedRecord } from "#src/review/state/models/recovered-state/recovered-state.js";

interface RecordUpdate {
  prior: LocatedRecord;
  next: FindingRecord;
  changed: boolean;
  reply: string | null;
  reason: string;
}

export interface RecordUpdateInput {
  snapshot: PullSnapshot;
  headSha: string;
  recovered: LocatedRecord[];
  planned: FindingRecord[];
  priorEntries: PriorFinding[];
}

/** Brings the records an earlier pass already published up to date, in place on GitHub. */
export interface RecordUpdater {
  /**
   * A record is indexed in its new form only once its marker write succeeded; on failure the last
   * confirmed record stays in the index (contract §5.2).
   */
  apply(input: RecordUpdateInput, state: PublishState): Promise<void>;
}

const GitHubRecordUpdaterPropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
});
export type GitHubRecordUpdaterProps = z.input<typeof GitHubRecordUpdaterPropsSchema>;

export class GitHubRecordUpdater implements RecordUpdater {
  private static readonly findingSeparator = "\n\n---\n\n";

  private readonly codec = new JsonReviewCodec();
  private readonly props: z.output<typeof GitHubRecordUpdaterPropsSchema>;

  constructor(props: GitHubRecordUpdaterProps) {
    this.props = GitHubRecordUpdaterPropsSchema.parse(props);
  }

  async apply(input: RecordUpdateInput, state: PublishState): Promise<void> {
    const { client, repo } = this.props;
    const number = input.snapshot.pull.number;
    const recoveredById = new Map(input.recovered.map((entry) => [entry.record.finding.id, entry]));
    const entries = new Map(input.priorEntries.map((entry) => [entry.id, entry]));
    const bodyGroups = new Map<number, RecordUpdate[]>();

    for (const next of input.planned) {
      const prior = recoveredById.get(next.finding.id);
      if (prior === undefined) continue;

      const entry = entries.get(next.finding.id);
      const update: RecordUpdate = {
        prior,
        next,
        changed: JSON.stringify(prior.record) !== JSON.stringify(next),
        reply: this.transitionReply(prior.record, next, entry, input.headSha),
        reason: entry?.reason ?? "",
      };
      if (prior.location.kind === "review_body") {
        bodyGroups.set(prior.location.review_id, [...(bodyGroups.get(prior.location.review_id) ?? []), update]);
        continue;
      }
      if (update.changed) {
        try {
          await client.write("PATCH", `/repos/${repo}/pulls/comments/${prior.location.comment_id}`, { body: this.codec.render(next) });
        } catch (error) {
          state.problems.push(`could not persist the update to ${next.finding.id}: ${(error as Error).message}`);
          this.keep(update, state);
          continue;
        }
      }
      this.accept(update, state);
      await this.reply(update, number, state);
    }

    for (const [reviewId, updates] of bodyGroups) await this.updateReviewBody(reviewId, updates, input.snapshot, state);
  }

  private async updateReviewBody(reviewId: number, updates: RecordUpdate[], snapshot: PullSnapshot, state: PublishState): Promise<void> {
    const { client, repo } = this.props;
    const number = snapshot.pull.number;
    const separator = GitHubRecordUpdater.findingSeparator;

    if (!updates.some((update) => update.changed)) {
      for (const update of updates) {
        this.accept(update, state);
        await this.reply(update, number, state);
      }
      return;
    }

    const original = snapshot.reviews.find((review) => review.id === reviewId);
    const header = (original?.body ?? "").split(separator)[0] ?? "";
    try {
      await client.write("PUT", `/repos/${repo}/pulls/${number}/reviews/${reviewId}`, {
        body: [header, ...updates.map((update) => this.codec.render(update.next))].join(separator),
      });
      for (const update of updates) {
        this.accept(update, state);
        await this.reply(update, number, state);
      }
    } catch (error) {
      state.problems.push(`could not update the findings in review ${reviewId}: ${(error as Error).message}`);
      for (const update of updates) this.keep(update, state);
    }
  }

  private accept(update: RecordUpdate, state: PublishState): void {
    state.published.push({ record: update.next, location: update.prior.location, url: update.prior.url });
    if (update.changed)
      state.transitions.push({
        id: update.next.finding.id,
        from: update.prior.record.status,
        to: update.next.status,
        updated: JSON.stringify(update.prior.record.finding) !== JSON.stringify(update.next.finding),
        reason: update.reason,
      });
  }

  private keep(update: RecordUpdate, state: PublishState): void {
    state.published.push({ record: update.prior.record, location: update.prior.location, url: update.prior.url });
  }

  private async reply(update: RecordUpdate, number: number, state: PublishState): Promise<void> {
    if (update.reply === null) return;

    const { client, repo } = this.props;
    const location = update.prior.location;
    try {
      if (location.kind === "review_comment")
        await client.write("POST", `/repos/${repo}/pulls/${number}/comments/${location.comment_id}/replies`, { body: update.reply });
      else
        await client.write("POST", `/repos/${repo}/issues/${number}/comments`, {
          body: `**${update.next.finding.id}** (${update.next.finding.subject})\n\n${update.reply}`,
        });
    } catch (error) {
      state.problems.push(`could not post the reply for ${update.next.finding.id}: ${(error as Error).message}`);
    }
  }

  /** An updated finding overwrites the root marker, so the full preceding record lives on in the reply. */
  private transitionReply(prior: FindingRecord, next: FindingRecord, entry: PriorFinding | undefined, headSha: string): string | null {
    const reason = entry?.reason ?? "";
    const shortSha = reviewBodyChunker.shortSha(headSha);
    if (prior.status === "open" && next.status === "resolved") return `**Resolved** at \`${shortSha}\`: ${reason}`;
    if (prior.status === "open" && next.status === "withdrawn")
      return `**Withdrawn** (${entry?.status === "withdrawn" ? entry.withdrawal_basis.replaceAll("_", " ") : "withdrawn"}): ${reason}`;
    if (JSON.stringify(prior.finding) !== JSON.stringify(next.finding) || JSON.stringify(prior.decision) !== JSON.stringify(next.decision)) {
      const previous = this.codec.render(prior).replace("<!-- code-review:finding ", "<!-- flight-rules-review:previous ");
      return `**Updated** at \`${shortSha}\`: ${reason}\n\n<details>\n<summary>Previous version</summary>\n\n${previous}\n\n</details>`;
    }
    if (entry?.status === "still_open" && entry.reply) return entry.reply;
    return null;
  }
}
