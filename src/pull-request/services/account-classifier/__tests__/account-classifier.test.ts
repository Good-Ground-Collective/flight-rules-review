import { describe, expect, it } from "vitest";
import { GitHubAccountClassifier } from "#src/pull-request/services/account-classifier/account-classifier.js";

describe("GitHubAccountClassifier", () => {
  const classifier = new GitHubAccountClassifier();

  it.each([
    ["a user account", { id: 1, login: "octocat", type: "User" }, true],
    ["a bot account", { id: 2, login: "app[bot]", type: "Bot" }, false],
    ["a deleted account", null, false],
  ])("treats %s correctly", (_case, user, human) => {
    expect(classifier.isHuman(user)).toBe(human);
  });
});
