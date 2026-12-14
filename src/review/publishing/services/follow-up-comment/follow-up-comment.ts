import { OptionalNitpicks } from "@good-ground-collective/flight-rules/review";
import type { OptionalNitpickBundle, OptionalNitpickEntry } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type { PullSnapshot } from "#src/pull-request/models/snapshot/pull-snapshot.js";
import { FOLLOW_UP_MARKER } from "#src/review/publishing/models/follow-up-marker/follow-up-marker.js";
import type { FollowUpRead, FollowUpSaveResult } from "#src/review/publishing/models/follow-up-read/follow-up-read.js";
import { FollowUpBodySchema } from "#src/review/publishing/schemas/follow-up-body/follow-up-body-schema.js";
import { MarkdownFollowUpRenderer } from "#src/review/publishing/services/follow-up-comment/follow-up-renderer.js";

/** Keeps the pull request's one potential-follow-up-issue comment up to date. */
export interface FollowUpComment {
  render(bundle: OptionalNitpickBundle): string;
  /** Reads the bundle from the App's own comment in the snapshot; any other author's comment is ignored. */
  read(snapshot: PullSnapshot): FollowUpRead;
  /**
   * Edits the comment when its id is known, otherwise creates it. Failures are returned, never thrown.
   * A body of 60,000 characters or more (only possible when the JSON bundle alone is that large) is refused
   * without a write, because GitHub rejects comments over 65,536 characters and the JSON is never cut.
   */
  save(prNumber: number, commentId: number | null, bundle: OptionalNitpickBundle): Promise<FollowUpSaveResult>;
  /** Merges new entries into what the comment holds and saves it, leaving an unreadable comment untouched. */
  upsert(snapshot: PullSnapshot, incoming: OptionalNitpickEntry[]): Promise<FollowUpSaveResult>;
}

const GitHubFollowUpCommentPropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
  botId: z.number().describe("The App's own user id; only comments it wrote are trusted."),
});
export type GitHubFollowUpCommentProps = z.input<typeof GitHubFollowUpCommentPropsSchema>;

export class GitHubFollowUpComment implements FollowUpComment {
  static readonly marker = FOLLOW_UP_MARKER;

  private readonly props: z.output<typeof GitHubFollowUpCommentPropsSchema>;
  private readonly renderer = new MarkdownFollowUpRenderer();
  private readonly bundles = new OptionalNitpicks();

  constructor(props: GitHubFollowUpCommentProps) {
    this.props = GitHubFollowUpCommentPropsSchema.parse(props);
  }

  render(bundle: OptionalNitpickBundle): string {
    return this.renderer.render(bundle);
  }

  read(snapshot: PullSnapshot): FollowUpRead {
    const own = snapshot.issueComments
      .filter((comment) => comment.user?.id === this.props.botId && (comment.body ?? "").trimStart().startsWith(GitHubFollowUpComment.marker))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const latest = own[0];
    if (latest === undefined) return { commentId: null, bundle: { version: 1, entries: [] }, unreadable: false, problems: [], notes: [] };

    const notes = own.length > 1 ? [`found ${own.length} follow-up comments; using the most recently updated`] : [];
    const parsed = FollowUpBodySchema.safeParse(latest.body ?? "");
    if (!parsed.success) {
      const reason = parsed.error.issues.map((issue) => issue.message).join("; ");
      return {
        commentId: latest.id,
        bundle: { version: 1, entries: [] },
        unreadable: true,
        problems: [`follow-up comment ${latest.html_url} has an unreadable bundle (${reason}); repair or delete it`],
        notes,
      };
    }
    return { commentId: latest.id, bundle: parsed.data, unreadable: false, problems: [], notes };
  }

  async save(prNumber: number, commentId: number | null, bundle: OptionalNitpickBundle): Promise<FollowUpSaveResult> {
    const { client, repo } = this.props;
    const body = this.render(bundle);
    if (body.length >= MarkdownFollowUpRenderer.maxBodyLength)
      return {
        saved: false,
        problem: `the follow-up comment is ${body.length} characters for ${bundle.entries.length} entries, over the ${MarkdownFollowUpRenderer.maxBodyLength} limit; it was not written`,
      };

    try {
      if (commentId !== null) {
        await client.write("PATCH", `/repos/${repo}/issues/comments/${commentId}`, { body });
        return { saved: true, commentId };
      }
      const created = await client.write<{ id: number }>("POST", `/repos/${repo}/issues/${prNumber}/comments`, { body });
      return { saved: true, commentId: created.id };
    } catch (error) {
      return { saved: false, problem: `could not save the follow-up comment: ${(error as Error).message}` };
    }
  }

  async upsert(snapshot: PullSnapshot, incoming: OptionalNitpickEntry[]): Promise<FollowUpSaveResult> {
    const existing = this.read(snapshot);
    if (existing.unreadable) return { saved: false, problem: existing.problems.join("; ") };

    const merged = this.bundles.merge(existing.bundle, incoming);
    return this.save(snapshot.pull.number, existing.commentId, merged);
  }
}
