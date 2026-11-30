import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LoadedReviewPolicy } from "@good-ground-collective/flight-rules/review";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthorityCommenterDirectory } from "#src/action-steps/services/context-gathering/commenter-directory.js";
import { ReviewerContextFiles } from "#src/action-steps/services/context-gathering/context-files.js";
import { ThreadedPriorFindings } from "#src/action-steps/services/context-gathering/prior-findings.js";
import type { IssueComment, ReviewComment } from "#src/pull-request/models/wire/pull-request-wire.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import type { RecoveredState } from "#src/review/state/models/recovered-state/recovered-state.js";

describe("ReviewerContextFiles", () => {
  let directory: string;
  let files: ReviewerContextFiles;
  const read = (name: string): string => readFileSync(join(directory, name), "utf8");
  const readJson = (name: string): Record<string, unknown> => JSON.parse(read(name)) as Record<string, unknown>;

  const human = { id: 11, login: "reviewer", type: "User" };
  const issueComment = (id: number, user: IssueComment["user"], body: string): IssueComment => ({
    id,
    body,
    user,
    html_url: `https://github.com/o/r/pull/7#issuecomment-${id}`,
    created_at: "2026-01-02T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
  });
  const reply: ReviewComment = {
    ...issueComment(302, human, "i disagree"),
    path: "src/a.ts",
    line: 3,
    in_reply_to_id: 301,
    pull_request_review_id: 2,
  };
  const recovered: RecoveredState = {
    summaryCommentId: 77,
    state: undefined,
    records: [{ record: reviewFixtures.record(), location: { kind: "review_comment", comment_id: 301 }, url: "https://github.com/o/r/pull/7#discussion_r301" }],
    informational: [],
    unrecovered: [],
    stateUnreadable: false,
    problems: [],
    notes: ["recovered unindexed finding f-0123456789 from a partial post"],
  };
  const snapshot = reviewFixtures.snapshot({
    issueComments: [reviewFixtures.summaryComment("summary"), issueComment(202, human, "hello")],
    reviewComments: [reviewFixtures.findingComment(301, recovered.records[0]!.record), reply],
    reviews: [{ id: 401, body: "looks odd", user: human, state: "COMMENTED", html_url: "u401", commit_id: reviewFixtures.HEAD }],
    threads: [{ id: "T1", isResolved: true, resolvedBy: { login: "reviewer", databaseId: 11, type: "User" }, rootCommentId: 301 }],
  });
  const authority = [{ login: "reviewer", id: 11, human: true, decides: true, basis: "explicit decision-owner mapping (only for the roles it maps)" }];

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "context-files-"));
    files = new ReviewerContextFiles({ directory });
  });

  it("writes prior-findings.json with the snake_case keys the reviewer reads", () => {
    const priorFindings = new ThreadedPriorFindings().build({
      snapshot,
      recovered,
      directory: new AuthorityCommenterDirectory({ authority }),
      commitsSince: [{ sha: "e".repeat(40), message: "second" }],
    });

    files.writePriorFindings(priorFindings);

    const file = readJson("prior-findings.json");
    const [entry] = file.records as Record<string, unknown>[];
    expect(Object.keys(file)).toEqual(["last_reviewed_sha", "commits_since", "recovery_notes", "records"]);
    expect(file).toMatchObject({ last_reviewed_sha: null, commits_since: [{ sha: "e".repeat(40), message: "second" }], recovery_notes: recovered.notes });
    expect(Object.keys(entry!)).toEqual(["id", "status", "record", "artifact", "thread", "replies"]);
    expect(entry).toMatchObject({
      id: "f-0123456789",
      status: "open",
      artifact: { kind: "review_comment", comment_id: 301, url: "https://github.com/o/r/pull/7#discussion_r301" },
      thread: { thread_id: "T1", resolved: true, resolved_by: { login: "reviewer", databaseId: 11, type: "User" } },
      replies: [{ comment_id: 302, url: "https://github.com/o/r/pull/7#issuecomment-302", created_at: "2026-01-02T00:00:00Z", author: authority[0], body: "i disagree" }],
    });
    expect(Object.keys((entry!.replies as Record<string, unknown>[])[0]!)).toEqual(["comment_id", "url", "created_at", "author", "body"]);
  });

  it("points body findings at conversation.json and marks unknown commenters", () => {
    const body = { ...recovered, records: [{ ...recovered.records[0]!, location: { kind: "review_body" as const, review_id: 401 } }] };
    const priorFindings = new ThreadedPriorFindings().build({
      snapshot: reviewFixtures.snapshot({ reviewComments: [reply] }),
      recovered: body,
      directory: new AuthorityCommenterDirectory({ authority: [] }),
      commitsSince: "first review of this PR",
    });

    files.writePriorFindings(priorFindings);

    const [entry] = readJson("prior-findings.json").records as Record<string, unknown>[];
    expect(entry).toMatchObject({ replies: "body finding: replies are in conversation.json" });
    expect(entry).not.toHaveProperty("thread");
    const commenters = new AuthorityCommenterDirectory({ authority: [] });
    expect(commenters.person(human)).toEqual({ login: "reviewer", id: 11, human: true, decides: false, basis: "unknown" });
    expect(commenters.person(null)).toBeNull();
  });

  it("writes conversation.json with snake_case comment and review keys", () => {
    files.writeConversation({
      issueComments: [{ commentId: 202, url: "u202", createdAt: "2026-01-02T00:00:00Z", author: authority[0]!, body: "hello" }],
      reviews: [{ reviewId: 401, state: "COMMENTED", url: "u401", author: null, body: "looks odd" }],
    });

    const file = readJson("conversation.json");
    expect(Object.keys(file)).toEqual(["issue_comments", "reviews"]);
    expect(file).toEqual({
      issue_comments: [{ comment_id: 202, url: "u202", created_at: "2026-01-02T00:00:00Z", author: authority[0], body: "hello" }],
      reviews: [{ review_id: 401, state: "COMMENTED", url: "u401", author: null, body: "looks odd" }],
    });
    expect(Object.keys((file.reviews as Record<string, unknown>[])[0]!)).toEqual(["review_id", "state", "url", "author", "body"]);
  });

  it("writes pull-request.json from the snapshot, with previous_filename only for renames", () => {
    files.writePullRequest({
      repository: "o/r",
      number: 7,
      url: "https://github.com/o/r/pull/7",
      title: "t",
      body: null,
      author: { login: "author", id: 10 },
      head: { ref: "feature", sha: reviewFixtures.HEAD },
      base: { ref: "main", sha: "b".repeat(40), mergeBase: "m".repeat(40), defaultBranch: "main" },
      stacked: false,
      changedLines: 2,
      files: [
        { filename: "src/a.ts", status: "modified", additions: 2, deletions: 0 },
        { filename: "src/c.ts", status: "renamed", additions: 0, deletions: 0, previousFilename: "src/b.ts" },
      ],
    });

    const file = readJson("pull-request.json");
    expect(Object.keys(file)).toEqual(["repository", "number", "url", "title", "body", "author", "head", "base", "stacked", "changed_lines", "files"]);
    expect(file.base).toEqual({ ref: "main", sha: "b".repeat(40), merge_base: "m".repeat(40), default_branch: "main" });
    expect(file.files).toEqual([
      { filename: "src/a.ts", status: "modified", additions: 2, deletions: 0 },
      { filename: "src/c.ts", status: "renamed", additions: 0, deletions: 0, previous_filename: "src/b.ts" },
    ]);
  });

  it("writes the review materials and the Tier A list per charter", () => {
    const policy = {
      method: "METHOD",
      contract: "CONTRACT",
      charter: "CHARTERS",
      tierA: ["M-1"],
      charters: [{ id: "coding-charter-typescript", language: "typescript", appliesTo: ["**/*.ts"], tierA: ["M-3"], contents: "x" }],
    } as LoadedReviewPolicy;

    files.writeReviewMaterials(policy);

    expect([read("method.md"), read("contract.md"), read("charters.md")]).toEqual(["METHOD", "CONTRACT", "CHARTERS"]);
    expect(readJson("tier-a.json")).toEqual([{ charter: "coding-charter-typescript", language: "typescript", appliesTo: ["**/*.ts"], tierA: ["M-3"] }]);
  });

  it("writes the diff, history, repository rules and authority as text", () => {
    files.writeDiff("diff --git a b");
    files.writeHistory({ mergeBase: "m".repeat(40), headSha: "h".repeat(40), commitLog: "commit x", files: [{ path: "a.ts", log: "" }, { path: "b.ts", log: "abc1234 2026-01-01 fix" }] });
    files.writeRepositoryRules({
      trustedRef: "t".repeat(40),
      defaultBranch: "main",
      rules: { trustedRef: "t".repeat(40), contextPath: "CODE-REVIEW.md", sources: [{ path: "CODE-REVIEW.md", contents: "Be nice" }], missing: [] },
    });
    files.writeAuthority({ policyDescription: "Policy.", commenters: [...authority, { login: "bot", id: 5, human: false, decides: false, basis: "bot or app account" }] });

    expect(read("diff.patch")).toBe("diff --git a b\n");
    expect(read("history.txt")).toBe(
      `# Commits in this PR (${"m".repeat(12)}..${"h".repeat(12)})\ncommit x\n\n# Recent history of each changed file before this PR\n## a.ts\n(no history)\n## b.ts\nabc1234 2026-01-01 fix\n`,
    );
    expect(read("repo-rules.md")).toBe(`# Repository rules at trusted commit ${"t".repeat(40)} (main)\n\nMissing: none\n\n## CODE-REVIEW.md\n\nBe nice`);
    expect(read("authority.md")).toBe(
      "Policy.\n\nCommenters:\n- @reviewer (id 11): human, can decide (explicit decision-owner mapping (only for the roles it maps))\n- @bot (id 5): bot, cannot decide (bot or app account)\n",
    );
  });
});
