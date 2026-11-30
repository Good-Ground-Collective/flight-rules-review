import type { FindingRecord } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { RecordLocation } from "#src/review/state/models/recovered-state/recovered-state.js";

const PersonSchema = z
  .object({ login: z.string(), id: z.number(), human: z.boolean(), decides: z.boolean(), basis: z.string() })
  .nullable();

const ReplySchema = z
  .object({ commentId: z.number(), url: z.string(), createdAt: z.string(), author: PersonSchema, body: z.string().nullable() })
  .transform((reply) => ({
    comment_id: reply.commentId,
    url: reply.url,
    created_at: reply.createdAt,
    author: reply.author,
    body: reply.body,
  }));

const CommitsSinceSchema = z.union([z.string(), z.array(z.object({ sha: z.string(), message: z.string() }))]);

const PriorRecordSchema = z
  .object({
    id: z.string(),
    status: z.string(),
    record: z.custom<FindingRecord>(),
    artifact: z.custom<RecordLocation & { url: string }>(),
    thread: z
      .object({ threadId: z.string(), resolved: z.boolean(), resolvedBy: z.unknown() })
      .transform((thread) => ({ thread_id: thread.threadId, resolved: thread.resolved, resolved_by: thread.resolvedBy }))
      .optional(),
    replies: z.union([z.string(), z.array(ReplySchema)]),
  })
  .transform((entry) => ({
    id: entry.id,
    status: entry.status,
    record: entry.record,
    artifact: entry.artifact,
    thread: entry.thread,
    replies: entry.replies,
  }));

/** `prior-findings.json` as the reviewer reads it: snake_case like the findings contract. */
export const PriorFindingsFileSchema = z
  .object({
    lastReviewedSha: z.string().optional(),
    commitsSince: CommitsSinceSchema,
    recoveryNotes: z.array(z.string()),
    records: z.array(PriorRecordSchema),
  })
  .transform((file) => ({
    last_reviewed_sha: file.lastReviewedSha ?? null,
    commits_since: file.commitsSince,
    recovery_notes: file.recoveryNotes,
    records: file.records,
  }));
export type PriorFindingsFileInput = z.input<typeof PriorFindingsFileSchema>;

/** `conversation.json`: the PR conversation and other reviews, as data for the reviewer. */
export const ConversationFileSchema = z
  .object({
    issueComments: z.array(ReplySchema),
    reviews: z.array(
      z
        .object({ reviewId: z.number(), state: z.string(), url: z.string(), author: PersonSchema, body: z.string().nullable() })
        .transform((review) => ({
          review_id: review.reviewId,
          state: review.state,
          url: review.url,
          author: review.author,
          body: review.body,
        })),
    ),
  })
  .transform((file) => ({ issue_comments: file.issueComments, reviews: file.reviews }));
export type ConversationFileInput = z.input<typeof ConversationFileSchema>;

/** `pull-request.json`: PR metadata, changed files and the reviewed head. */
export const PullRequestFileSchema = z
  .object({
    repository: z.string(),
    number: z.number(),
    url: z.string(),
    title: z.string(),
    body: z.string().nullable(),
    author: z.object({ login: z.string(), id: z.number() }),
    head: z.object({ ref: z.string(), sha: z.string() }),
    base: z.object({ ref: z.string(), sha: z.string(), mergeBase: z.string(), defaultBranch: z.string() }),
    stacked: z.boolean(),
    changedLines: z.number(),
    files: z.array(
      z.object({
        filename: z.string(),
        status: z.string(),
        additions: z.number(),
        deletions: z.number(),
        previousFilename: z.string().optional(),
      }),
    ),
  })
  .transform((file) => ({
    repository: file.repository,
    number: file.number,
    url: file.url,
    title: file.title,
    body: file.body,
    author: file.author,
    head: file.head,
    base: { ref: file.base.ref, sha: file.base.sha, merge_base: file.base.mergeBase, default_branch: file.base.defaultBranch },
    stacked: file.stacked,
    changed_lines: file.changedLines,
    files: file.files.map(({ filename, status, additions, deletions, previousFilename }) => ({
      filename,
      status,
      additions,
      deletions,
      ...(previousFilename ? { previous_filename: previousFilename } : {}),
    })),
  }));
export type PullRequestFileInput = z.input<typeof PullRequestFileSchema>;

/** `tier-a.json`: every Tier A mandate of each charter selected for this PR. */
export const TierAFileSchema = z.array(
  z.object({ charter: z.string(), language: z.string().nullable(), appliesTo: z.array(z.string()), tierA: z.array(z.string()) }),
);
export type TierAFileInput = z.input<typeof TierAFileSchema>;
