import { describe, expect, it } from "vitest";
import { skipReasons } from "#src/action-steps/services/context-gathering/skip-reasons.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

describe("PullSkipReasons", () => {
  const snapshot = reviewFixtures.snapshot();
  const base = { snapshot, repo: "o/r", skipLabel: "skip-review", expectedHeadSha: "" };

  it("reviews an open same-repository pull request", () => {
    expect(skipReasons.reasonFor(base)).toBe("");
  });

  it("skips a pull request that is not open", () => {
    const closed = reviewFixtures.snapshot({ pull: { ...snapshot.pull, state: "closed" } });

    expect(skipReasons.reasonFor({ ...base, snapshot: closed })).toBe("PR #7 is not open");
  });

  it("skips a draft", () => {
    const draft = reviewFixtures.snapshot({ pull: { ...snapshot.pull, draft: true } });

    expect(skipReasons.reasonFor({ ...base, snapshot: draft })).toBe("PR #7 is a draft");
  });

  it("skips a pull request from a fork or from a deleted repository", () => {
    expect(skipReasons.reasonFor({ ...base, repo: "other/r" })).toBe("PR #7 comes from a fork");
    const gone = reviewFixtures.snapshot({ pull: { ...snapshot.pull, head: { ...snapshot.pull.head, repo: null } } });

    expect(skipReasons.reasonFor({ ...base, snapshot: gone })).toBe("PR #7 comes from a fork");
  });

  it("skips a labelled pull request, and ignores labels when no skip label is configured", () => {
    const labelled = reviewFixtures.snapshot({ pull: { ...snapshot.pull, labels: [{ name: "skip-review" }] } });

    expect(skipReasons.reasonFor({ ...base, snapshot: labelled })).toBe("PR #7 has the `skip-review` label");
    expect(skipReasons.reasonFor({ ...base, snapshot: labelled, skipLabel: "" })).toBe("");
  });

  it("skips a stale event and names both heads", () => {
    const reason = skipReasons.reasonFor({ ...base, expectedHeadSha: "d".repeat(40) });

    expect(reason).toBe(`stale event: it ran for ddddddd but the PR head is ${reviewFixtures.HEAD.slice(0, 7)}`);
  });
});
