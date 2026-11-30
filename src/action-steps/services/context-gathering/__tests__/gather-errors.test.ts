import { describe, expect, it } from "vitest";
import { ManualReviewRefusedError, MissingCommitError, WorkspaceHeadMismatchError } from "#src/action-steps/services/context-gathering/gather-errors.js";

describe("gather errors", () => {
  it("names the sender and permission when a manual review is refused", () => {
    const error = new ManualReviewRefusedError({ login: "sender", permission: "read" });

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ManualReviewRefusedError");
    expect(error.message).toBe("@sender lacks write access (read); refusing a manual review");
  });

  it("names the head the workspace should have been checked out at", () => {
    const error = new WorkspaceHeadMismatchError({ headSha: "abc123" });

    expect(error.name).toBe("WorkspaceHeadMismatchError");
    expect(error.message).toBe("workspace is not checked out at the PR head abc123");
  });

  it("tells the user to fetch full history when a commit is missing", () => {
    const error = new MissingCommitError({ sha: "abc123" });

    expect(error.name).toBe("MissingCommitError");
    expect(error.message).toBe("commit abc123 is missing from the checkout; check out with fetch-depth: 0");
  });
});
