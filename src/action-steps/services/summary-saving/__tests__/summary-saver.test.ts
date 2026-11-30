import { describe, expect, it } from "vitest";
import { GitHubSummarySaver } from "#src/action-steps/services/summary-saving/summary-saver.js";
import { FakeClient } from "#src/github/__tests__/fixtures/fake-client.js";

describe("GitHubSummarySaver", () => {
  it("edits the existing summary comment", async () => {
    const client = new FakeClient();

    const result = await new GitHubSummarySaver({ client, repo: "o/r", prNumber: 7, summaryCommentId: 77 }).save("body");

    expect(result).toEqual({ saved: true });
    expect(client.writes).toEqual([{ method: "PATCH", path: "/repos/o/r/issues/comments/77", body: { body: "body" } }]);
  });

  it("creates the summary on the first pass and edits that comment afterwards", async () => {
    const client = new FakeClient();
    const saver = new GitHubSummarySaver({ client, repo: "o/r", prNumber: 7, summaryCommentId: null });

    await saver.save("first");
    await saver.save("second");

    expect(client.writes).toEqual([
      { method: "POST", path: "/repos/o/r/issues/7/comments", body: { body: "first" } },
      { method: "PATCH", path: "/repos/o/r/issues/comments/5000", body: { body: "second" } },
    ]);
  });

  it("reports a failed save as a problem", async () => {
    const client = new FakeClient();
    client.failOn = () => new Error("403 forbidden");

    const result = await new GitHubSummarySaver({ client, repo: "o/r", prNumber: 7, summaryCommentId: 77 }).save("body");

    expect(result).toEqual({ saved: false, problem: "could not save the summary and state: 403 forbidden" });
  });
});
