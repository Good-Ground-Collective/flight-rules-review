import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Review } from "@good-ground-collective/flight-rules/review";
import { vi } from "vitest";
import { FakeGitHubApi } from "#src/action-steps/__tests__/fixtures/fake-github-api.js";
import { ActionReviewPoster } from "#src/action-steps/services/review-posting/review-poster.js";
import { actionEnvStub } from "#src/config/__tests__/fixtures/action-env-stub.js";
import { ProcessActionEnvironment } from "#src/config/services/action-environment/action-environment.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

/** Runs the post step against a fake GitHub API and an output directory, collecting what it logs. */
export class PosterHarness {
  api = new FakeGitHubApi();
  outDir = "";
  errors: string[] = [];
  logs: string[] = [];

  setUp(): void {
    this.api = new FakeGitHubApi();
    this.api.install();
    this.outDir = mkdtempSync(join(tmpdir(), "post-out-"));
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

  poster(env: Record<string, string> = {}): ActionReviewPoster {
    actionEnvStub.apply({
      GITHUB_REPOSITORY: "o/r",
      GH_TOKEN: "token",
      GITHUB_API_URL: "https://api.example.test",
      GITHUB_GRAPHQL_URL: "https://api.example.test/graphql",
      PR_NUMBER: "7",
      APP_SLUG: "app",
      KIT_HOME: "/unused",
      OUT_DIR: this.outDir,
      ...env,
    });
    return new ActionReviewPoster({ environment: new ProcessActionEnvironment() });
  }

  writeTranscript(pass: string, transcript: unknown[]): void {
    mkdirSync(join(this.outDir, "transcripts"), { recursive: true });
    writeFileSync(join(this.outDir, "transcripts", `${pass}.json`), JSON.stringify(transcript));
  }

  finished(review: Review): unknown[] {
    return [{ type: "result", subtype: "success", is_error: false, structured_output: review }];
  }

  serveReviewApi(options: { comments?: unknown[]; rejectCommentWrite?: boolean } = {}): void {
    const snapshot = reviewFixtures.snapshot();
    this.api.routes.set("/repos/o/r/pulls/7", snapshot.pull);
    this.api.routes.set("/repos/o/r/pulls/7/files", snapshot.files);
    this.api.routes.set("/repos/o/r/issues/7/comments", options.comments ?? []);
    if (options.rejectCommentWrite !== true) this.api.routes.set("/repos/o/r/issues/comments/31", {});
    this.api.routes.set("/repos/o/r/pulls/7/comments", []);
    this.api.routes.set("/repos/o/r/pulls/7/reviews", []);
    this.api.routes.set("/graphql", { data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } } });
  }
}
