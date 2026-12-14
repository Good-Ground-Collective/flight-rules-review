import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { OptionalNitpicks, type NewFinding, type Review } from "@good-ground-collective/flight-rules/review";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeGitHubApi } from "#src/action-steps/__tests__/fixtures/fake-github-api.js";
import { PosterHarness } from "#src/action-steps/__tests__/fixtures/poster-harness.js";
import { gatherStates } from "#src/action-steps/__tests__/fixtures/gather-state-builder.js";
import { JsonGatherStateFile } from "#src/action-steps/services/gather-state/gather-state-file.js";
import { FakeClient } from "#src/github/__tests__/fixtures/fake-client.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { SUMMARY_MARKER } from "#src/review/state/models/recovered-state/recovered-state.js";
import { GitHubFollowUpComment } from "#src/review/publishing/services/follow-up-comment/follow-up-comment.js";

describe("ActionReviewPoster", () => {
  const harness = new PosterHarness();
  let api: FakeGitHubApi;
  let outDir: string;
  let errors: string[];
  let logs: string[];

  const poster = (env: Record<string, string> = {}) => harness.poster(env);
  const serveReviewApi = (options: { comments?: unknown[]; rejectCommentWrite?: boolean } = {}) => harness.serveReviewApi(options);
  const writeTranscript = (pass: string, transcript: unknown[]) => harness.writeTranscript(pass, transcript);
  const finished = (review: Review) => harness.finished(review);

  beforeEach(() => {
    harness.setUp();
    ({ api, outDir, errors, logs } = harness);
  });

  afterEach(() => harness.tearDown());

  it("posts nothing for a pull request the gather step skipped", async () => {
    new JsonGatherStateFile({ directory: outDir }).write(gatherStates.state({ skipReason: "PR #7 is a draft" }));

    const code = await poster().run();

    expect(code).toBe(0);
    expect(logs).toEqual(["No review posted: PR #7 is a draft"]);
    expect(api.requests).toEqual([]);
  });

  it("fails with the parse error when the gather state has the wrong shape", async () => {
    writeFileSync(join(outDir, "gather-state.json"), JSON.stringify({ ...gatherStates.state(), prNumber: "seven" }));

    const code = await poster().run();

    expect(code).toBe(1);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^::error::InvalidGatherStateError: gather state .*gather-state\.json is invalid: .*prNumber/s);
    expect(api.requests).toEqual([]);
  });

  it("discards a pass whose pull request head moved after the review started", async () => {
    new JsonGatherStateFile({ directory: outDir }).write(gatherStates.state({ incompleteReason: "too big" }));
    const pull = reviewFixtures.snapshot().pull;
    api.routes.set("/repos/o/r/pulls/7", { ...pull, head: { ...pull.head, sha: "d".repeat(40) } });

    const code = await poster().run();

    expect(code).toBe(0);
    expect(logs).toEqual([`::notice::PR head moved from ${reviewFixtures.HEAD.slice(0, 7)} to ddddddd; discarding this stale pass`]);
    expect(api.requests).toEqual(["GET /repos/o/r/pulls/7"]);
  });

  it("indexes the changes since the last review, and none when that head was not trusted", () => {
    const changes = poster().changesSinceReview(gatherStates.state({ changesSinceReview: "diff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n@@ -3 +3 @@\n-3\n+three\n" }));

    expect(changes?.touches("a.ts", 3)).toBe(true);
    expect(changes?.touches("a.ts", 1)).toBe(false);
    expect(poster().changesSinceReview(gatherStates.state({ changesSinceReview: null }))).toBeUndefined();
  });

  describe("late findings", () => {
    const CHANGED_LINE_40 = "diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -40 +40 @@\n-old\n+new\n";
    const followUpPath = "/repos/o/r/issues/7/comments";
    const bundles = new OptionalNitpicks();
    const minorOldCode = reviewFixtures.newFinding({ severity: "minor", blocking: false, line: 3, subject: "Extract the retry policy" });
    const majorOldCode = reviewFixtures.newFinding({ severity: "major", blocking: true, line: 3, subject: "Validate the input before use" });

    const run = async (review: Review, options: { changes?: string | null; comments?: unknown[]; rejectCommentWrite?: boolean; env?: Record<string, string> } = {}): Promise<number> => {
      new JsonGatherStateFile({ directory: outDir }).write(gatherStates.state({ changesSinceReview: options.changes === undefined ? CHANGED_LINE_40 : options.changes }));
      writeTranscript("primary", finished(review));
      serveReviewApi(options);
      return poster(options.env).run();
    };

    const followUpBodies = (): string[] =>
      api.writes.map((write) => write.body as { body?: string }).flatMap((body) => (body.body?.startsWith(GitHubFollowUpComment.marker) ? [body.body] : []));

    const existingComment = (finding: NewFinding) =>
      reviewFixtures.followUpComment(31, new GitHubFollowUpComment({ client: new FakeClient(), repo: "o/r", botId: reviewFixtures.BOT.id }).render(reviewFixtures.followUpBundle(bundles.entry(finding))));

    it("writes a deferred finding to a new follow-up comment and still approves", async () => {
      const code = await run(reviewFixtures.review([minorOldCode], "APPROVED"));

      expect(code).toBe(0);
      expect(logs).toContain("Outcome: APPROVED");
      expect(followUpBodies()).toHaveLength(1);
      expect(followUpBodies()[0]).toContain("Extract the retry policy");
      expect(api.requests.filter((request) => request === `POST ${followUpPath}`)).toHaveLength(2);
    });

    it("updates the existing follow-up comment, keeping what it held", async () => {
      const earlier = reviewFixtures.newFinding({ severity: "trivial", blocking: false, line: 4, subject: "Rename the helper" });

      const code = await run(reviewFixtures.review([minorOldCode], "APPROVED"), { comments: [existingComment(earlier)] });
      const body = followUpBodies()[0] ?? "";

      expect(code).toBe(0);
      expect(api.requests).toContain("PATCH /repos/o/r/issues/comments/31");
      expect(body).toContain("Extract the retry policy");
      expect(body).toContain("Rename the helper");
    });

    it("does not write the comment when the merged bundle equals the existing one", async () => {
      const code = await run(reviewFixtures.review([minorOldCode], "APPROVED"), { comments: [existingComment(minorOldCode)] });

      expect(code).toBe(0);
      expect(followUpBodies()).toEqual([]);
      expect(api.requests).not.toContain("PATCH /repos/o/r/issues/comments/31");
    });

    it("approves when the only blocker was deferred, instead of ending INCOMPLETE", async () => {
      const code = await run(reviewFixtures.review([majorOldCode], "CHANGES_NEEDED"));

      expect(code).toBe(0);
      expect(logs).toContain("Outcome: APPROVED");
      expect(followUpBodies()[0]).toContain("Validate the input before use");
    });

    it("posts the finding and blocks when it ranks at the threshold", async () => {
      await run(reviewFixtures.review([majorOldCode], "CHANGES_NEEDED"), { env: { LATE_FINDING_THRESHOLD: "major" } });

      expect(api.requests).toContain("POST /repos/o/r/pulls/7/reviews");
      expect(JSON.stringify(api.writes)).toContain("Validate the input before use");
      expect(followUpBodies()).toEqual([]);
    });

    it("posts every finding when the last reviewed head is unknown", async () => {
      await run(reviewFixtures.review([majorOldCode], "CHANGES_NEEDED"), { changes: null });

      expect(api.requests).toContain("POST /repos/o/r/pulls/7/reviews");
      expect(JSON.stringify(api.writes)).toContain("Validate the input before use");
      expect(followUpBodies()).toEqual([]);
    });

    it("reports a failed comment write as a problem and ends INCOMPLETE", async () => {
      const earlier = reviewFixtures.newFinding({ severity: "trivial", blocking: false, line: 4, subject: "Rename the helper" });

      const code = await run(reviewFixtures.review([minorOldCode], "APPROVED"), { comments: [existingComment(earlier)], rejectCommentWrite: true });

      expect(code).toBe(1);
      expect(logs).toContain("Outcome: INCOMPLETE");
      expect(logs.some((line) => line.startsWith("::warning::could not save the follow-up comment:"))).toBe(true);
    });

    it("reports an unreadable follow-up comment and leaves it untouched", async () => {
      const unreadable = reviewFixtures.followUpComment(31, `${GitHubFollowUpComment.marker}\nno bundle here`);

      const code = await run(reviewFixtures.review([minorOldCode], "APPROVED"), { comments: [unreadable] });

      expect(code).toBe(1);
      expect(logs).toContain("Outcome: INCOMPLETE");
      expect(logs).toContain(
        "::warning::follow-up comment https://github.com/o/r/pull/7#issuecomment-31 has an unreadable bundle (it has no fenced json block); repair or delete it",
      );
      expect(followUpBodies()).toEqual([]);
      expect(api.requests).not.toContain("PATCH /repos/o/r/issues/comments/31");
    });

    it("logs the deferred count and fingerprints on a dry run instead of writing", async () => {
      const code = await run(reviewFixtures.review([minorOldCode], "APPROVED"), { env: { DRY_RUN: "true" } });

      expect(code).toBe(0);
      expect(logs).toContain(`::notice::dry run: would write the follow-up comment with 1 deferred finding(s): ${bundles.fingerprint(minorOldCode)}`);
      expect(api.writes.filter((write) => write.request !== "POST /graphql")).toEqual([]);
    });
  });

  describe("prior findings whose evidence cannot be verified", () => {
    const record = reviewFixtures.record();
    const fixCommit = { kind: "commit" as const, sha: reviewFixtures.HEAD };
    const authorsOwnResolution = { kind: "thread_resolution" as const, thread_id: "PRRT_kwDOexample", author_id: reviewFixtures.AUTHOR.id };

    const run = async (priorFindings: Review["prior_findings"]): Promise<number> => {
      const gathered = gatherStates.state();
      new JsonGatherStateFile({ directory: outDir }).write({
        ...gathered,
        recovered: { ...gathered.recovered, records: [{ record, location: { kind: "review_comment", comment_id: 301 }, url: "https://github.com/o/r/pull/7#discussion_r301" }] },
      });
      writeTranscript("primary", finished({ ...reviewFixtures.review([], "APPROVED"), prior_findings: priorFindings }));
      serveReviewApi();
      api.routes.set("/repos/o/r/pulls/comments/301", {});
      api.routes.set("/repos/o/r/pulls/7/comments/301/replies", {});
      return poster().run();
    };

    const savedSummary = (): string =>
      api.writes.map((write) => write.body as { body?: string }).find((body) => body.body?.startsWith(SUMMARY_MARKER))?.body ?? "";

    it("closes a finding on its fix commit and notes the PR author's own thread resolution instead of ending INCOMPLETE", async () => {
      const code = await run([{ status: "resolved", id: record.finding.id, reason: "Fixed at the head.", evidence: [fixCommit, authorsOwnResolution] }]);

      expect(code).toBe(0);
      expect(logs).toContain("Outcome: APPROVED");
      expect(logs).not.toContain("Outcome: INCOMPLETE");
      expect(logs.filter((line) => line.startsWith("::warning::"))).toEqual([]);
      expect(savedSummary()).toContain("Reconciliation notes");
      expect(savedSummary()).toContain("thread_resolution");
    });

    it("keeps a finding open and blocks when the only evidence is the PR author's own thread resolution", async () => {
      const code = await run([{ status: "resolved", id: record.finding.id, reason: "The thread was resolved.", evidence: [authorsOwnResolution] }]);

      expect(code).toBe(1);
      expect(logs).toContain("Outcome: CHANGES_NEEDED");
      expect(savedSummary()).toContain("Validate the input before use");
      expect(savedSummary()).toContain("Reconciliation notes");
      expect(savedSummary()).toContain(`evidence for ${record.finding.id} could not be validated; kept open`);
    });

    it("still ends INCOMPLETE when an updated finding rests on evidence that cannot be verified", async () => {
      const { finding } = record;
      const updatedFinding = { ...finding, severity: "minor" as const };

      const code = await run([{ status: "still_open", id: finding.id, reason: "Narrowed.", evidence: [authorsOwnResolution], updated_finding: updatedFinding }]);

      expect(code).toBe(1);
      expect(logs).toContain("Outcome: INCOMPLETE");
    });
  });
});
