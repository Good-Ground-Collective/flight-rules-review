import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import type { HistoricGather } from "#src/action-steps/models/historic-gather/historic-gather.js";
import { WorkspaceHeadMismatchError } from "#src/action-steps/services/context-gathering/gather-errors.js";
import { HistoricMissingCommitError } from "#src/action-steps/services/historic-gathering/historic-gather-errors.js";
import { GitHistoricReviewContextGatherer } from "#src/action-steps/services/historic-gathering/historic-review-context-gatherer.js";
import { RepositoryDist } from "#src/review/__tests__/fixtures/repository-dist.js";

describe("GitHistoricReviewContextGatherer", () => {
  const kitHome = new RepositoryDist().path;
  let workspace: string;
  let outDir: string;
  let base: string;
  let head: string;

  const git = (...args: string[]): string =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: workspace, encoding: "utf8" }).trim();

  const gatherer = (overrides: Partial<ConstructorParameters<typeof GitHistoricReviewContextGatherer>[0]> = {}): GitHistoricReviewContextGatherer =>
    new GitHistoricReviewContextGatherer({
      workspace,
      baseSha: base,
      headSha: head,
      repository: "o/r",
      kitHome,
      outDir,
      contextPath: "CODE-REVIEW.md",
      maxChangedLines: 100,
      title: "Recorded title",
      body: "Recorded body",
      requireFileCoverage: false,
      passSettings: { model: "claude-opus-5-5", maxTurns: 100, lenses: [] },
      ...overrides,
    });

  const flightRulesRequired = (schema: Record<string, unknown>): string[] =>
    (schema as { properties: { extensions: { properties: { flight_rules: { required: string[] } } } } }).properties.extensions.properties.flight_rules.required;

  const primaryPrompt = (gathered: HistoricGather): string => readFileSync(gathered.passes[0]?.promptFile ?? "", "utf8");

  const contextJson = (name: string): Record<string, unknown> => JSON.parse(readFileSync(join(outDir, "context", name), "utf8")) as Record<string, unknown>;

  beforeEach(() => {
    workspace = mkdtempSync(join(tmpdir(), "historic-workspace-"));
    outDir = mkdtempSync(join(tmpdir(), "historic-out-"));
    git("init", "-q");
    writeFileSync(join(workspace, "a.ts"), "1\n2\n3\n");
    writeFileSync(join(workspace, "CODE-REVIEW.md"), "Trusted rules.\n");
    git("add", "-A");
    git("commit", "-q", "-m", "base");
    base = git("rev-parse", "HEAD");
    writeFileSync(join(workspace, "a.ts"), "1\n2\nthree\n");
    writeFileSync(join(workspace, "CODE-REVIEW.md"), "Rules rewritten by the change.\n");
    writeFileSync(join(workspace, "b.ts"), "new\n");
    git("add", "-A");
    git("commit", "-q", "-m", "head");
    head = git("rev-parse", "HEAD");
  });

  it("writes the same context files as the live gatherer without any GitHub access", () => {
    const gathered = gatherer().gather();

    expect(gathered.contextDir).toBe(join(outDir, "context"));
    expect(readdirSync(gathered.contextDir).sort()).toEqual(
      ["authority.md", "charters.md", "checks.json", "contract.md", "conversation.json", "diff.patch", "history.txt", "method.md", "prior-findings.json", "pull-request.json", "repo-rules.md", "tier-a.json"],
    );
    expect(readFileSync(join(gathered.contextDir, "diff.patch"), "utf8")).toContain("+three");
  });

  it("returns the recorded commits, the prompt, the schema and the charters", () => {
    const gathered = gatherer().gather();

    expect(gathered).toMatchObject({ headSha: head, baseSha: base, mergeBase: base, trustedRef: base, changedLines: 5, incompleteReason: "" });
    expect(primaryPrompt(gathered)).toContain(`head_sha: "${head}"`);
    expect(primaryPrompt(gathered)).toContain(`commit \`${base}\``);
    expect(primaryPrompt(gathered)).toContain(gathered.contextDir);
    expect((gathered.schema.required as string[]).includes("extensions")).toBe(true);
    expect(gathered.charters).toContain("coding-charter");
    expect(gathered.tierA.length).toBeGreaterThan(0);
  });

  it("leaves file coverage optional when it is not required and lists the head paths", () => {
    const gathered = gatherer().gather();

    expect(gathered).toMatchObject({ requireFileCoverage: false, changedPaths: ["CODE-REVIEW.md", "a.ts", "b.ts"] });
    expect(primaryPrompt(gathered)).toContain("File coverage is optional here.");
    expect(flightRulesRequired(gathered.schema)).not.toContain("coverage");
  });

  it("asks for and requires file coverage when told to", () => {
    const gathered = gatherer({ requireFileCoverage: true }).gather();

    expect(gathered.requireFileCoverage).toBe(true);
    expect(primaryPrompt(gathered)).toContain("File coverage is required.");
    expect(flightRulesRequired(gathered.schema)).toContain("coverage");
  });

  it("builds pull-request.json from the supplied title and body and the git change set", () => {
    gatherer().gather();

    expect(contextJson("pull-request.json")).toMatchObject({
      repository: "o/r",
      title: "Recorded title",
      body: "Recorded body",
      head: { sha: head },
      base: { sha: base, merge_base: base },
      stacked: false,
      changed_lines: 5,
      files: [
        { filename: "CODE-REVIEW.md", status: "modified", additions: 1, deletions: 1 },
        { filename: "a.ts", status: "modified", additions: 1, deletions: 1 },
        { filename: "b.ts", status: "added", additions: 1, deletions: 0 },
      ],
    });
  });

  it("leaves prior findings and the conversation empty and marks CI unavailable", () => {
    gatherer().gather();

    expect(contextJson("prior-findings.json")).toEqual({ last_reviewed_sha: null, commits_since: "first review of this change", recovery_notes: [], records: [] });
    expect(contextJson("conversation.json")).toEqual({ issue_comments: [], reviews: [] });
    expect(contextJson("checks.json")).toMatchObject({
      head_sha: head,
      available: false,
      note: expect.stringContaining("CI results were not collected: this review covers a recorded head, not a live pull request."),
      check_runs: [],
    });
  });

  it("reads the repository rules at the base commit, not at the head", () => {
    gatherer().gather();

    const rules = readFileSync(join(outDir, "context", "repo-rules.md"), "utf8");
    expect(rules).toContain(`trusted commit ${base}`);
    expect(rules).toContain("Trusted rules.");
    expect(rules).not.toContain("Rules rewritten by the change.");
  });

  it("plans a lens pass after the primary pass with its own prompt, model and turns", () => {
    const gathered = gatherer({ passSettings: { model: "claude-opus-5-5", maxTurns: 100, lenses: ["design"], lensModel: "claude-lens", lensMaxTurns: 30 } }).gather();

    expect(gathered.passes.map(({ id, role, lens, model, maxTurns }) => ({ id, role, lens, model, maxTurns }))).toEqual([
      { id: "primary", role: "primary", lens: undefined, model: "claude-opus-5-5", maxTurns: 100 },
      { id: "lens-1", role: "lens", lens: "design", model: "claude-lens", maxTurns: 30 },
    ]);
    expect(readFileSync(gathered.passes[1]?.promptFile ?? "", "utf8")).toContain("Your lens is **design**");
    expect(readFileSync(join(outDir, "pass-plan.json"), "utf8")).toContain('"id": "lens-1"');
  });

  it("ends incomplete without writing context when the change exceeds the line limit", () => {
    const gathered = gatherer({ maxChangedLines: 4 }).gather();

    expect(gathered.incompleteReason).toBe("the recorded change touches 5 lines, above the 4-line review limit");
    expect(gathered.passes).toEqual([]);
    expect(existsSync(join(gathered.contextDir, "diff.patch"))).toBe(false);
  });

  it("refuses a workspace that is not checked out at the recorded head", () => {
    git("checkout", "-q", base);

    expect(() => gatherer().gather()).toThrow(new WorkspaceHeadMismatchError({ headSha: head }));
  });

  it("names a base commit the workspace history lacks", () => {
    const missing = "f".repeat(40);

    expect(() => gatherer({ baseSha: missing }).gather()).toThrow(new HistoricMissingCommitError({ sha: missing }));
  });
});
