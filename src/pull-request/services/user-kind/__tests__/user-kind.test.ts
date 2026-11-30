import { describe, expect, it } from "vitest";
import { GitHubUserKind } from "#src/pull-request/services/user-kind/user-kind.js";

describe("GitHubUserKind", () => {
  const kind = new GitHubUserKind();

  it.each([
    ["a user account", { id: 1, login: "octocat", type: "User" }, true],
    ["a bot account", { id: 2, login: "app[bot]", type: "Bot" }, false],
    ["a deleted account", null, false],
  ])("treats %s correctly", (_case, user, human) => {
    expect(kind.isHuman(user)).toBe(human);
  });
});
