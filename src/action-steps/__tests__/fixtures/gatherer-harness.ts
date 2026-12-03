import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, vi } from "vitest";
import { FakeGitHubApi } from "#src/action-steps/__tests__/fixtures/fake-github-api.js";
import { ActionReviewContextGatherer } from "#src/action-steps/services/context-gathering/review-context-gatherer.js";
import { actionEnvStub } from "#src/config/__tests__/fixtures/action-env-stub.js";
import { ProcessActionEnvironment } from "#src/config/services/action-environment/action-environment.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { RepositoryDist } from "#src/review/__tests__/fixtures/repository-dist.js";

/** Runs the gather step against a fake GitHub API, a scratch workspace and an output directory. */
export class GathererHarness {
  readonly botPath = "/users/app%5Bbot%5D";
  api = new FakeGitHubApi();
  outDir = "";
  outputFile = "";
  workspace = "";
  errors: string[] = [];
  logs: string[] = [];

  setUp(): void {
    this.api = new FakeGitHubApi();
    this.api.install();
    this.outDir = mkdtempSync(join(tmpdir(), "gather-out-"));
    this.outputFile = join(this.outDir, "github-output");
    writeFileSync(this.outputFile, "");
    this.workspace = mkdtempSync(join(tmpdir(), "gather-workspace-"));
    this.errors = [];
    this.logs = [];
    vi.spyOn(console, "error").mockImplementation((line: string) => void this.errors.push(line));
    vi.spyOn(console, "log").mockImplementation((line: string) => void this.logs.push(line));
  }

  tearDown(): void {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  }

  gatherer(env: Record<string, string> = {}): ActionReviewContextGatherer {
    actionEnvStub.apply({
      GITHUB_REPOSITORY: "o/r",
      GH_TOKEN: "token",
      GITHUB_API_URL: "https://api.example.test",
      GITHUB_GRAPHQL_URL: "https://api.example.test/graphql",
      PR_NUMBER: "7",
      APP_SLUG: "app",
      KIT_HOME: "/unused",
      MODEL: "claude-opus-5-5",
      MAX_TURNS: "100",
      OUT_DIR: this.outDir,
      WORKSPACE: this.workspace,
      GITHUB_OUTPUT: this.outputFile,
      ...env,
    });
    return new ActionReviewContextGatherer({ environment: new ProcessActionEnvironment() });
  }

  serve(pull: Record<string, unknown> = {}): void {
    const snapshot = reviewFixtures.snapshot();
    this.api.routes.set(this.botPath, reviewFixtures.BOT);
    this.api.routes.set("/repos/o/r/pulls/7", { ...snapshot.pull, ...pull });
    this.api.routes.set("/repos/o/r/pulls/7/files", snapshot.files);
    this.api.routes.set("/repos/o/r/issues/7/comments", []);
    this.api.routes.set("/repos/o/r/pulls/7/comments", []);
    this.api.routes.set("/repos/o/r/pulls/7/reviews", []);
    this.api.routes.set("/graphql", { data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } } });
  }

  savedState(): Record<string, unknown> {
    return JSON.parse(readFileSync(join(this.outDir, "gather-state.json"), "utf8")) as Record<string, unknown>;
  }

  git(...args: string[]): string {
    return execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: this.workspace, encoding: "utf8" }).trim();
  }

  /** Gathers a one-commit checkout with the built `dist` as the kit, so prompts and schema are the shipped ones, and returns the step outputs. */
  async gatheredOutputs(env: Record<string, string>): Promise<string> {
    writeFileSync(join(this.workspace, "a.ts"), "1\n");
    this.git("init", "-q");
    this.git("add", "-A");
    this.git("commit", "-q", "-m", "first");
    const head = this.git("rev-parse", "HEAD");
    this.serve({ head: { sha: head, ref: "feature", repo: { full_name: "o/r" } }, base: { sha: head, ref: "main", repo: { full_name: "o/r", default_branch: "main" } }, changed_files: 1 });
    this.api.routes.set("/repos/o/r/branches/main", { commit: { sha: head } });

    const code = await this.gatherer({ KIT_HOME: new RepositoryDist().path, ...env }).run();

    expect(this.errors).toEqual([]);
    expect(code).toBe(0);
    return readFileSync(this.outputFile, "utf8");
  }
}
