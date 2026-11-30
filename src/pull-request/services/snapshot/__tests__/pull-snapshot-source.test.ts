import { ZodError } from "zod";
import { describe, expect, it } from "vitest";
import { GitHubPullSnapshotSource } from "#src/pull-request/services/snapshot/pull-snapshot-source.js";
import { threadPageBuilder } from "#src/pull-request/services/snapshot/__tests__/fixtures/thread-page-builder.js";
import { FakeSnapshotClient } from "#src/pull-request/services/snapshot/__tests__/fixtures/fake-snapshot-client.js";

describe("GitHubPullSnapshotSource", () => {
  const source = (client: FakeSnapshotClient) => new GitHubPullSnapshotSource({ client, repo: "o/r" });

  it("loads the pull request from its REST path", async () => {
    const client = new FakeSnapshotClient();
    client.pull = { number: 7 };
    expect(await source(client).pull(7)).toEqual({ number: 7 });
    expect(client.gets).toEqual(["/repos/o/r/pulls/7"]);
  });

  it("rejects a repository that is not owner/name", () => {
    expect(() => new GitHubPullSnapshotSource({ client: new FakeSnapshotClient(), repo: "nope" })).toThrow(ZodError);
  });

  it("gathers files, comments and reviews, and follows review thread pages across two queries", async () => {
    const client = new FakeSnapshotClient();
    client.pull = { number: 7 };
    client.lists = {
      "/repos/o/r/pulls/7/files": [{ filename: "a.ts" }],
      "/repos/o/r/issues/7/comments": [{ id: 1 }],
      "/repos/o/r/pulls/7/comments": [{ id: 2 }],
      "/repos/o/r/pulls/7/reviews": [{ id: 3 }],
    };
    client.threadPages = [
      threadPageBuilder.page([threadPageBuilder.thread("T1", { login: "alice", databaseId: 11, __typename: "User" }, 101)], "cursor-1"),
      threadPageBuilder.page([threadPageBuilder.thread("T2", null, null)], null),
    ];

    const snapshot = await source(client).snapshot(7);

    expect(snapshot.files).toEqual([{ filename: "a.ts" }]);
    expect(snapshot.issueComments).toEqual([{ id: 1 }]);
    expect(snapshot.reviewComments).toEqual([{ id: 2 }]);
    expect(snapshot.reviews).toEqual([{ id: 3 }]);
    expect(snapshot.threads).toEqual([
      { id: "T1", isResolved: true, resolvedBy: { login: "alice", databaseId: 11, type: "User" }, rootCommentId: 101 },
      { id: "T2", isResolved: false, resolvedBy: null, rootCommentId: null },
    ]);
    expect(client.paginated.sort()).toEqual(Object.keys(client.lists).sort());
    expect(client.gets).toEqual(["/repos/o/r/pulls/7"]);
    expect(snapshot.pull).toEqual({ number: 7 });
    expect(client.graphqlVariables).toEqual([
      { owner: "o", name: "r", number: 7, cursor: null },
      { owner: "o", name: "r", number: 7, cursor: "cursor-1" },
    ]);
  });
});
