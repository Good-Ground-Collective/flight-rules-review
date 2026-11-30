import { describe, expect, it } from "vitest";
import { FakeClient } from "#src/github/__tests__/fixtures/fake-client.js";
import { GitHubError } from "#src/github/services/client/client-errors.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import type { PostTarget, ReviewSubmission } from "#src/review/publishing/models/publish-state/publish-state.js";
import { GitHubFindingPoster } from "#src/review/publishing/services/finding-posting/finding-poster.js";

const { BOT, HEAD } = reviewFixtures;

describe("GitHubFindingPoster", () => {
  const target: PostTarget = { number: 7, headSha: HEAD, botId: BOT.id };
  const emptyState = () => reviewFixtures.publishState();
  const poster = (client: FakeClient, log: string[] = []) => new GitHubFindingPoster({ client, repo: "o/r", log: (line) => log.push(line) });
  const rejected = (method: string, path: string) => new GitHubError({ status: 422, method, path, detail: "line could not be resolved" });

  describe("GitHubFindingPoster.postFileLevel", () => {
    it("reports failed, and logs the move to the review body, when the comment was confirmed not created", async () => {
      const client = new FakeClient();
      client.failOn = (method, path) => (path.endsWith("/pulls/7/comments") ? rejected(method, path) : undefined);
      const log: string[] = [];
      const state = emptyState();

      const outcome = await poster(client, log).postFileLevel(reviewFixtures.record({ line: 40 }), "src/a.ts", target, state);

      expect(outcome).toBe("failed");
      expect(log).toEqual(["file-level comment for f-0123456789 failed, moving it to the review body: GitHub POST /repos/o/r/pulls/7/comments failed with 422: line could not be resolved"]);
      expect(state.published).toEqual([]);
    });

    it("treats a lookup that finds no created comment as failed, never as unknown, in a dry run", async () => {
      const client = new FakeClient();
      client.dryRun = true;
      client.listingFails = true;
      client.failOn = (method, path) => (path.endsWith("/pulls/7/comments") ? rejected(method, path) : undefined);

      expect(await poster(client).postFileLevel(reviewFixtures.record({ line: 40 }), "src/a.ts", target, emptyState())).toBe("failed");
    });

    it("posts a file-level comment and remembers its id", async () => {
      const client = new FakeClient();
      const state = emptyState();

      const outcome = await poster(client).postFileLevel(reviewFixtures.record({ line: 40 }), "src/a.ts", target, state);

      expect(outcome).toBe("posted");
      expect(client.writes[0]?.body).toMatchObject({ commit_id: HEAD, path: "src/a.ts", subject_type: "file" });
      expect(state.knownComments.size).toBe(1);
      expect(state.published[0]?.location).toEqual({ kind: "review_comment", comment_id: [...state.knownComments][0] });
    });
  });

  describe("GitHubFindingPoster.submitReview", () => {
    const submission = (overrides: Partial<ReviewSubmission>): ReviewSubmission => ({ target, header: "header", event: "COMMENT", inline: [], body: [], ...overrides });
    const placement = { kind: "inline" as const, path: "src/a.ts", line: 3 };

    it("moves a finding to the review body when the inline rejection is followed by a failed file-level post", async () => {
      const client = new FakeClient();
      client.failOn = (method, path, body) => {
        const inlineReview = path.endsWith("/reviews") && ((body as { comments?: unknown[] }).comments ?? []).length > 0;
        return inlineReview || path.endsWith("/pulls/7/comments") ? rejected(method, path) : undefined;
      };
      const record = reviewFixtures.record();
      const state = emptyState();

      await poster(client).submitReview(submission({ inline: [{ record, placement }] }), state);

      expect(state.problems).toEqual([]);
      expect(client.writes).toHaveLength(1);
      expect(client.writes[0]?.path).toBe("/repos/o/r/pulls/7/reviews");
      expect(state.published.map((entry) => entry.location)).toEqual([{ kind: "review_body", review_id: client.reviews[0]?.id }]);
    });

    it("indexes inline comments from a dry run without listing them from GitHub", async () => {
      const client = new FakeClient();
      client.dryRun = true;
      const record = reviewFixtures.record();
      const state = emptyState();

      await poster(client).submitReview(submission({ inline: [{ record, placement }] }), state);

      expect(state.problems).toEqual([]);
      expect(state.published).toHaveLength(1);
      expect(state.published[0]?.location.kind).toBe("review_comment");
    });

    it("reports the rejection as a problem when a lone chunk is rejected and no inline findings can be demoted", async () => {
      const client = new FakeClient();
      client.failOn = (method, path) => rejected(method, path);
      const state = emptyState();

      await poster(client).submitReview(submission({ body: [reviewFixtures.record({ path: "", line: 0 })] }), state);

      expect(state.problems).toEqual(["could not submit the findings review: GitHub POST /repos/o/r/pulls/7/reviews failed with 422: line could not be resolved"]);
      expect(state.published).toEqual([]);
    });

    it("submits the header alone when there are no findings to carry", async () => {
      const client = new FakeClient();

      await poster(client).submitReview(submission({ event: "REQUEST_CHANGES" }), emptyState());

      expect(client.writes[0]?.body).toMatchObject({ body: "header", event: "REQUEST_CHANGES", comments: [] });
    });
  });
});
