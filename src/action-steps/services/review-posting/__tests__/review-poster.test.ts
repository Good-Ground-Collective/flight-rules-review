import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGitHubApi } from "#src/action-steps/__tests__/fixtures/fake-github-api.js";
import { gatherStates } from "#src/action-steps/__tests__/fixtures/gather-state-builder.js";
import { JsonGatherStateFile } from "#src/action-steps/services/gather-state/gather-state-file.js";
import { ActionReviewPoster } from "#src/action-steps/services/review-posting/review-poster.js";
import { ProcessActionEnvironment } from "#src/config/services/action-environment/action-environment.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

describe("ActionReviewPoster", () => {
  let api: FakeGitHubApi;
  let outDir: string;
  let errors: string[];
  let logs: string[];

  const poster = (): ActionReviewPoster =>
    new ActionReviewPoster({
      environment: new ProcessActionEnvironment({
        env: {
          GITHUB_REPOSITORY: "o/r",
          GH_TOKEN: "token",
          GITHUB_API_URL: "https://api.example.test",
          GITHUB_GRAPHQL_URL: "https://api.example.test/graphql",
          PR_NUMBER: "7",
          APP_SLUG: "app",
          KIT_HOME: "/unused",
          OUT_DIR: outDir,
        },
      }),
    });

  beforeEach(() => {
    api = new FakeGitHubApi();
    api.install();
    outDir = mkdtempSync(join(tmpdir(), "post-out-"));
    errors = [];
    logs = [];
    vi.spyOn(console, "error").mockImplementation((line: string) => void errors.push(line));
    vi.spyOn(console, "log").mockImplementation((line: string) => void logs.push(line));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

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
});
