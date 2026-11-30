import { describe, expect, it } from "vitest";
import { FakeClient } from "#src/github/__tests__/fixtures/fake-client.js";
import { GitHubError } from "#src/github/services/client/client-errors.js";
import type { GitHubClient } from "#src/github/services/client/client.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { GitHubReviewPublisher } from "#src/review/publishing/services/publisher/review-publisher.js";

const { AUTHOR, BOT, HEAD } = reviewFixtures;

const publisher = new GitHubReviewPublisher({ client: new FakeClient() as unknown as GitHubClient, repo: "o/r", log: () => {} });

describe("activeChangesRequested", () => {
  it("treats only the latest non-comment review as the effective state", () => {
    const review = (id: number, state: string) => ({ id, state, user: BOT, body: "", html_url: "", commit_id: HEAD });
    expect(publisher.activeChangesRequested([review(1, "CHANGES_REQUESTED"), review(2, "COMMENTED")], BOT.id).map((r) => r.id)).toEqual([1]);
    expect(publisher.activeChangesRequested([review(1, "CHANGES_REQUESTED"), review(2, "DISMISSED")], BOT.id)).toEqual([]);
  });
});

describe("publish", () => {
  const publish = (client: FakeClient, overrides = {}) =>
    new GitHubReviewPublisher({ client: client as unknown as GitHubClient, repo: "o/r", log: () => {} }).publish({
      snapshot: reviewFixtures.snapshot(),
      headSha: HEAD,
      botId: BOT.id,
      recovered: [],
      planned: [],
      priorEntries: [],
      outcome: "APPROVED" as const,
      requestChanges: true,
      summaryUrl: "https://s",
      ...overrides,
    });

  it("submits new blocking findings as a REQUEST_CHANGES review and indexes their comment ids", async () => {
    const client = new FakeClient();
    const inline = reviewFixtures.record();
    const body = reviewFixtures.record({ id: "f-cccccccccc", path: "", line: 0 });
    const result = await publish(client, { planned: [inline, body], outcome: "CHANGES_NEEDED" });
    expect(result.problems).toEqual([]);
    const review = client.writes.find((write) => write.path.endsWith("/reviews"));
    expect(review?.body).toMatchObject({ event: "REQUEST_CHANGES", commit_id: HEAD });
    expect(result.records.map((entry) => entry.location.kind).sort()).toEqual(["review_body", "review_comment"]);
  });

  it("posts a gate review for a blocking outcome with no new findings and no active change request", async () => {
    const client = new FakeClient();
    await publish(client, { outcome: "ESCALATE" });
    expect(client.writes).toHaveLength(1);
    expect(client.writes[0]?.body).toMatchObject({ event: "REQUEST_CHANGES" });
  });

  it("comments without requesting changes when disabled", async () => {
    const client = new FakeClient();
    await publish(client, { planned: [reviewFixtures.record()], outcome: "CHANGES_NEEDED", requestChanges: false });
    expect(client.writes[0]?.body).toMatchObject({ event: "COMMENT" });
  });

  it("edits, replies to and queues resolution for a resolved inline finding", async () => {
    const client = new FakeClient();
    const prior = reviewFixtures.record();
    const resolved = { ...prior, status: "resolved" as const, evidence: [{ kind: "commit" as const, sha: HEAD }] };
    const result = await publish(
      client, {
        snapshot: reviewFixtures.snapshot({ threads: [{ id: "T1", isResolved: false, resolvedBy: null, rootCommentId: 1 }] }),
        recovered: [{ record: prior, location: { kind: "review_comment", comment_id: 1 }, url: "u" }],
        planned: [resolved],
        priorEntries: [{ id: prior.finding.id, status: "resolved", reason: "Fixed in abc.", evidence: resolved.evidence }],
      },
    );
    expect(client.writes.map((write) => `${write.method} ${write.path}`)).toEqual([
      "PATCH /repos/o/r/pulls/comments/1",
      "POST /repos/o/r/pulls/7/comments/1/replies",
    ]);
    expect((client.writes[1]?.body as { body: string }).body).toMatch(/^\*\*Resolved\*\* at `aaaaaaa`: Fixed in abc\./);
    expect(result.resolutions).toEqual(["T1"]);
    expect(result.transitions).toEqual([{ id: prior.finding.id, from: "open", to: "resolved", updated: false, reason: "Fixed in abc." }]);
  });

  it("keeps the confirmed record when the marker edit fails", async () => {
    const client = new FakeClient();
    client.failOn = (method, path) => (method === "PATCH" ? new GitHubError({ status: 500, method, path, detail: "boom" }) : undefined);
    const prior = reviewFixtures.record();
    const resolved = { ...prior, status: "resolved" as const, evidence: [{ kind: "commit" as const, sha: HEAD }] };
    const result = await publish(
      client, {
        snapshot: reviewFixtures.snapshot({ threads: [{ id: "T1", isResolved: false, resolvedBy: null, rootCommentId: 1 }] }),
        recovered: [{ record: prior, location: { kind: "review_comment", comment_id: 1 }, url: "u" }],
        planned: [resolved],
        priorEntries: [{ id: prior.finding.id, status: "resolved", reason: "Fixed.", evidence: resolved.evidence }],
      },
    );
    expect(result.records[0]?.record.status).toBe("open");
    expect(result.transitions).toEqual([]);
    expect(result.resolutions).toEqual([]);
    expect(result.problems[0]).toMatch(/could not persist the update/);
  });

  it("re-queues resolution for an already closed record whose thread is still open", async () => {
    const client = new FakeClient();
    const closed = { ...reviewFixtures.record(), status: "resolved" as const, evidence: [{ kind: "commit" as const, sha: HEAD }] };
    const result = await publish(
      client, {
        snapshot: reviewFixtures.snapshot({ threads: [{ id: "T9", isResolved: false, resolvedBy: null, rootCommentId: 1 }] }),
        recovered: [{ record: closed, location: { kind: "review_comment", comment_id: 1 }, url: "u" }],
        planned: [closed],
      },
    );
    expect(client.writes).toEqual([]);
    expect(result.resolutions).toEqual(["T9"]);
  });

  it("resolves every thread the app opened for a closed finding, including duplicates", async () => {
    const client = new FakeClient();
    const closed = { ...reviewFixtures.record(), status: "resolved" as const, evidence: [{ kind: "commit" as const, sha: HEAD }] };
    const result = await publish(
      client, {
        snapshot: reviewFixtures.snapshot({
          reviewComments: [reviewFixtures.findingComment(1, reviewFixtures.record()), reviewFixtures.findingComment(2, reviewFixtures.record()), reviewFixtures.findingComment(3, reviewFixtures.record(), AUTHOR), reviewFixtures.findingComment(4, reviewFixtures.record({ id: "f-dddddddddd" }))],
          threads: [1, 2, 3, 4].map((root) => ({ id: `T${root}`, isResolved: false, resolvedBy: null, rootCommentId: root })),
        }),
        recovered: [{ record: closed, location: { kind: "review_comment", comment_id: 2 }, url: "u" }],
        planned: [closed],
      },
    );
    expect(result.resolutions.sort()).toEqual(["T1", "T2"]);
  });

  it("keeps a review GitHub created despite reporting an error, instead of reposting its findings", async () => {
    const client = new FakeClient();
    let failed = false;
    client.landThenFail = (method, path) => {
      if (failed || !path.endsWith("/reviews")) return undefined;
      failed = true;
      return new GitHubError({ status: 422, method, path, detail: "An internal error occurred, please try again." });
    };
    const result = await publish(client, { planned: [reviewFixtures.record()], outcome: "CHANGES_NEEDED" });
    expect(result.problems).toEqual([]);
    expect(client.writes.map((write) => `${write.method} ${write.path}`)).toEqual(["POST /repos/o/r/pulls/7/reviews"]);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]?.location).toEqual({ kind: "review_comment", comment_id: client.comments[0]?.id });
  });

  it("never reposts when it cannot tell whether a failed review was created", async () => {
    const client = new FakeClient();
    client.listingFails = true;
    client.landThenFail = (method, path) => (path.endsWith("/reviews") ? new GitHubError({ status: 422, method, path, detail: "internal error" }) : undefined);
    const result = await publish(client, { planned: [reviewFixtures.record()], outcome: "CHANGES_NEEDED" });
    expect(client.writes).toHaveLength(1);
    expect(result.problems).toEqual([
      "could not submit the findings review: GitHub POST /repos/o/r/pulls/7/reviews failed with 422: internal error",
      "new finding f-0123456789 was not published",
    ]);
  });

  it("neither moves nor reposts a failed file-level comment it cannot check", async () => {
    const client = new FakeClient();
    client.listingFails = true;
    client.failOn = (method, path) => (path.endsWith("/pulls/7/comments") ? new GitHubError({ status: 502, method, path, detail: "bad gateway" }) : undefined);
    const result = await publish(client, { planned: [reviewFixtures.record({ line: 40 })], requestChanges: false });
    expect(client.writes).toEqual([]);
    expect(result.records).toEqual([]);
    expect(result.problems).toEqual(["new finding f-0123456789 was not published"]);
  });

  it("keeps a file-level comment GitHub created despite reporting an error", async () => {
    const client = new FakeClient();
    client.landThenFail = (method, path) => (path.endsWith("/pulls/7/comments") ? new GitHubError({ status: 502, method, path, detail: "bad gateway" }) : undefined);
    const outside = reviewFixtures.record({ line: 40 });
    const result = await publish(client, { planned: [outside], requestChanges: false });
    expect(result.problems).toEqual([]);
    expect(client.writes.map((write) => `${write.method} ${write.path}`)).toEqual(["POST /repos/o/r/pulls/7/comments"]);
    expect(result.records[0]?.location).toEqual({ kind: "review_comment", comment_id: client.comments[0]?.id });
  });

  it("does not replay posted chunks when a later chunk is rejected", async () => {
    const client = new FakeClient();
    let reviews = 0;
    client.failOn = (method, path) => {
      if (path.endsWith("/reviews") && ++reviews === 2) return new GitHubError({ status: 422, method, path, detail: "rejected" });
      return undefined;
    };
    const big = (n: number) => reviewFixtures.record({ id: `f-${String(n).padStart(10, "0")}`, path: "", line: 0, details: "d".repeat(15_000), discussion: "x".repeat(15_000) });
    const result = await publish(client, { planned: [reviewFixtures.record(), big(1), big(2)], outcome: "CHANGES_NEEDED" });
    const ids = result.records.map((entry) => entry.record.finding.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(client.writes.filter((write) => write.path.endsWith("/reviews"))).toHaveLength(1);
    expect(result.problems.some((problem) => /could not submit the findings review/.test(problem))).toBe(true);
  });

  it("falls back to file-level comments when GitHub rejects the inline review", async () => {
    const client = new FakeClient();
    let rejected = false;
    client.failOn = (method, path, body) => {
      if (!rejected && path.endsWith("/reviews") && ((body as { comments: unknown[] }).comments ?? []).length > 0) {
        rejected = true;
        return new GitHubError({ status: 422, method, path, detail: "line could not be resolved" });
      }
      return undefined;
    };
    const result = await publish(client, { planned: [reviewFixtures.record()], outcome: "CHANGES_NEEDED" });
    expect(result.problems).toEqual([]);
    expect(client.writes[0]?.body).toMatchObject({ subject_type: "file", path: "src/a.ts" });
    expect(result.records[0]?.location.kind).toBe("review_comment");
  });
});
