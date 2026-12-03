import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGitHubApi } from "#src/action-steps/__tests__/fixtures/fake-github-api.js";
import { ActionReviewContextGatherer } from "#src/action-steps/services/context-gathering/review-context-gatherer.js";
import { actionEnvStub } from "#src/config/__tests__/fixtures/action-env-stub.js";
import { ProcessActionEnvironment } from "#src/config/services/action-environment/action-environment.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { summaryRenderer } from "#src/review/publishing/services/summary/summary-renderer.js";
import { GitHubFollowUpComment } from "#src/review/publishing/services/follow-up-comment/follow-up-comment.js";
import { SUMMARY_MARKER } from "#src/review/state/models/recovered-state/recovered-state.js";
import { JsonReviewCodec, type ReviewOutcome } from "@good-ground-collective/flight-rules/review";

describe("ActionReviewContextGatherer", () => {
  const botPath = "/users/app%5Bbot%5D";
  let api: FakeGitHubApi;
  let outDir: string;
  let outputFile: string;
  let workspace: string;
  let errors: string[];
  let logs: string[];

  const gatherer = (env: Record<string, string> = {}): ActionReviewContextGatherer => {
    const values: Record<string, string> = {
      GITHUB_REPOSITORY: "o/r",
      GH_TOKEN: "token",
      GITHUB_API_URL: "https://api.example.test",
      GITHUB_GRAPHQL_URL: "https://api.example.test/graphql",
      PR_NUMBER: "7",
      APP_SLUG: "app",
      KIT_HOME: "/unused",
      OUT_DIR: outDir,
      WORKSPACE: workspace,
      GITHUB_OUTPUT: outputFile,
      ...env,
    };
    actionEnvStub.apply(values);
    return new ActionReviewContextGatherer({ environment: new ProcessActionEnvironment() });
  };

  const serve = (pull: Record<string, unknown> = {}): void => {
    const snapshot = reviewFixtures.snapshot();
    api.routes.set(botPath, reviewFixtures.BOT);
    api.routes.set("/repos/o/r/pulls/7", { ...snapshot.pull, ...pull });
    api.routes.set("/repos/o/r/pulls/7/files", snapshot.files);
    api.routes.set("/repos/o/r/issues/7/comments", []);
    api.routes.set("/repos/o/r/pulls/7/comments", []);
    api.routes.set("/repos/o/r/pulls/7/reviews", []);
    api.routes.set("/graphql", { data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } } });
  };

  const savedState = (): Record<string, unknown> => JSON.parse(readFileSync(join(outDir, "gather-state.json"), "utf8")) as Record<string, unknown>;

  beforeEach(() => {
    api = new FakeGitHubApi();
    api.install();
    outDir = mkdtempSync(join(tmpdir(), "gather-out-"));
    outputFile = join(outDir, "github-output");
    writeFileSync(outputFile, "");
    workspace = mkdtempSync(join(tmpdir(), "gather-workspace-"));
    errors = [];
    logs = [];
    vi.spyOn(console, "error").mockImplementation((line: string) => void errors.push(line));
    vi.spyOn(console, "log").mockImplementation((line: string) => void logs.push(line));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("refuses a manual review requested by someone without write access", async () => {
    api.routes.set("/repos/o/r/collaborators/sender/permission", { permission: "read" });

    const code = await gatherer({ EVENT_NAME: "issue_comment", SENDER_LOGIN: "sender" }).run();

    expect(code).toBe(1);
    expect(errors).toEqual(["::error::@sender lacks write access (read); refusing a manual review"]);
    expect(api.requests).toEqual(["GET /repos/o/r/collaborators/sender/permission"]);
  });

  it("skips a draft pull request but still saves the state and step outputs", async () => {
    serve({ draft: true });

    const code = await gatherer().run();

    expect(code).toBe(0);
    expect(logs).toEqual(["Skipping review: PR #7 is a draft"]);
    expect(savedState()).toMatchObject({ prNumber: 7, run: false, skipReason: "PR #7 is a draft", headSha: reviewFixtures.HEAD });
    const output = readFileSync(outputFile, "utf8");
    expect(output).toMatch(/^run<<(EOF_\w+)\nfalse\n\1\nskip<<(EOF_\w+)\ntrue\n\2\nhead_sha<<(EOF_\w+)\n[a]{40}\n\3\ncontext_dir<<(EOF_\w+)\n.*context\n\4\n$/);
    expect(existsSync(join(outDir, "context", "diff.patch"))).toBe(false);
  });

  it("ends INCOMPLETE without a reviewer when the file list is truncated", async () => {
    serve({ changed_files: 3001 });

    const code = await gatherer().run();

    expect(code).toBe(0);
    expect(savedState()).toMatchObject({ run: false, incompleteReason: expect.stringContaining("GitHub listed 1 of the PR's 3001 changed files") });
    expect(readFileSync(outputFile, "utf8")).toContain("\nfalse\n");
  });

  it("saves whether file coverage was requested and the paths the PR leaves at its head", async () => {
    serve({ changed_files: 3001 });

    await gatherer({ REQUIRE_FILE_COVERAGE: "true" }).run();

    expect(savedState()).toMatchObject({ requireFileCoverage: true, changedPaths: ["src/a.ts"] });
  });

  it("leaves file coverage off by default", async () => {
    serve({ changed_files: 3001 });

    await gatherer().run();

    expect(savedState()).toMatchObject({ requireFileCoverage: false });
  });

  it("ends INCOMPLETE when the pull request is above the changed-line limit", async () => {
    serve({ additions: 90, deletions: 20 });

    await gatherer({ MAX_CHANGED_LINES: "100" }).run();

    expect(savedState()).toMatchObject({
      incompleteReason: "the PR changes 110 lines, above the 100-line review limit; split it into smaller PRs",
    });
  });

  it("fails when the workspace is not at the pull request head", async () => {
    serve();
    execFileSync("git", ["init", "-q"], { cwd: workspace });
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x"], { cwd: workspace });

    const code = await gatherer().run();

    expect(code).toBe(1);
    expect(errors).toEqual([`::error::workspace is not checked out at the PR head ${reviewFixtures.HEAD}`]);
  });

  it("fails when the checkout lacks the trusted default-branch commit", async () => {
    execFileSync("git", ["init", "-q"], { cwd: workspace });
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x"], { cwd: workspace });
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: workspace, encoding: "utf8" }).trim();
    serve({ head: { sha: head, ref: "feature", repo: { full_name: "o/r" } } });
    api.routes.set("/repos/o/r/branches/main", { commit: { sha: "f".repeat(40) } });

    const code = await gatherer().run();

    expect(code).toBe(1);
    expect(errors).toEqual([`::error::commit ${"f".repeat(40)} is missing from the checkout; check out with fetch-depth: 0`]);
  });

  describe("changes since the last review", () => {
    const git = (...args: string[]): string =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: workspace, encoding: "utf8" }).trim();

    const reviewedAt = (sha: string, outcome: ReviewOutcome): void => {
      const index = new JsonReviewCodec().state(summaryRenderer.stateIndex({ headSha: sha, outcome, records: [], informational: [] }));
      api.routes.set("/repos/o/r/issues/7/comments", [reviewFixtures.summaryComment(`${SUMMARY_MARKER}\n${index}`)]);
    };

    let reviewed = "";
    let head = "";

    beforeEach(() => {
      git("init", "-q");
      writeFileSync(join(workspace, "a.ts"), "1\n2\n3\n");
      git("add", "-A");
      git("commit", "-q", "-m", "first");
      reviewed = git("rev-parse", "HEAD");
      writeFileSync(join(workspace, "a.ts"), "1\n2\nthree\n");
      git("commit", "-q", "-a", "-m", "second");
      head = git("rev-parse", "HEAD");
      serve({ head: { sha: head, ref: "feature", repo: { full_name: "o/r" } }, changed_files: 3001 });
    });

    it("saves null when nothing was recovered", async () => {
      await gatherer().run();

      expect(savedState()).toMatchObject({ changesSinceReview: null });
    });

    it("saves the diff from the last reviewed head when its pass completed", async () => {
      reviewedAt(reviewed, "CHANGES_NEEDED");

      await gatherer().run();

      expect(savedState()).toMatchObject({ changesSinceReview: expect.stringContaining("+three") });
    });

    it("saves null when the last reviewed head came from an INCOMPLETE pass, even though it is an ancestor", async () => {
      reviewedAt(reviewed, "INCOMPLETE");

      await gatherer().run();

      expect(savedState()).toMatchObject({ changesSinceReview: null });
    });
  });

  describe("the reviewer's instructions", () => {
    const git = (...args: string[]): string =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: workspace, encoding: "utf8" }).trim();

    const gatheredOutputs = async (env: Record<string, string>): Promise<string> => {
      writeFileSync(join(workspace, "a.ts"), "1\n");
      git("init", "-q");
      git("add", "-A");
      git("commit", "-q", "-m", "first");
      const head = git("rev-parse", "HEAD");
      serve({ head: { sha: head, ref: "feature", repo: { full_name: "o/r" } }, base: { sha: head, ref: "main", repo: { full_name: "o/r", default_branch: "main" } }, changed_files: 1 });
      api.routes.set("/repos/o/r/branches/main", { commit: { sha: head } });

      const code = await gatherer({ KIT_HOME: join(import.meta.dirname, "..", "..", "..", "..", "..", "dist"), ...env }).run();

      expect(errors).toEqual([]);
      expect(code).toBe(0);
      return readFileSync(outputFile, "utf8");
    };

    it("makes file coverage optional by default", async () => {
      const output = await gatheredOutputs({});

      expect(output).toContain("File coverage is optional here.");
      expect(output).not.toMatch(/"required":\[[^\]]*"coverage"/);
    });

    it("asks for file coverage and requires it in the schema when the input is on", async () => {
      const output = await gatheredOutputs({ REQUIRE_FILE_COVERAGE: "true" });

      expect(output).toContain("File coverage is required.");
      expect(output).toMatch(/"required":\[[^\]]*"coverage"/);
    });
  });

  describe("the reviewer's view of the conversation", () => {
    const git = (...args: string[]): string =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: workspace, encoding: "utf8" }).trim();

    const conversation = (): { issue_comments: { comment_id: number }[] } =>
      JSON.parse(readFileSync(join(outDir, "context", "conversation.json"), "utf8")) as { issue_comments: { comment_id: number }[] };

    it("leaves out the follow-up comment the App wrote, but keeps a lookalike from anyone else", async () => {
      writeFileSync(join(workspace, "a.ts"), "1\n");
      git("init", "-q");
      git("add", "-A");
      git("commit", "-q", "-m", "first");
      const head = git("rev-parse", "HEAD");
      serve({ head: { sha: head, ref: "feature", repo: { full_name: "o/r" } }, base: { sha: head, ref: "main", repo: { full_name: "o/r", default_branch: "main" } }, changed_files: 1 });
      const body = `${GitHubFollowUpComment.marker}\nlater`;
      api.routes.set("/repos/o/r/issues/7/comments", [
        reviewFixtures.followUpComment(31, body),
        reviewFixtures.followUpComment(32, body, reviewFixtures.AUTHOR),
        { ...reviewFixtures.followUpComment(33, "a human note", reviewFixtures.AUTHOR) },
      ]);
      api.routes.set("/repos/o/r/branches/main", { commit: { sha: head } });

      const code = await gatherer({ KIT_HOME: join(import.meta.dirname, "..", "..", "..", "..", "..", "dist") }).run();

      expect(errors).toEqual([]);
      expect(code).toBe(0);
      expect(conversation().issue_comments.map((comment) => comment.comment_id)).toEqual([32, 33]);
    });
  });
});
