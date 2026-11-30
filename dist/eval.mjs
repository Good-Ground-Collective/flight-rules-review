import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);
import {
  GitChangeHistory,
  LocalWorkspaceGit,
  ReviewerContextFiles,
  WorkspaceHeadMismatchError,
  checksFile,
  reviewerPrompt
} from "./chunks/chunk-6XGR6WSG.mjs";
import {
  reviewValidator,
  transcriptReader,
  usageLimitDetector
} from "./chunks/chunk-IVISBZDI.mjs";
import {
  FileReviewPolicy,
  ZodError,
  decisionAuthority,
  external_exports,
  reviewContract,
  strictMode
} from "./chunks/chunk-DGDYEIGX.mjs";

// src/config/schemas/eval-inputs/eval-input-schemas.ts
import { tmpdir } from "node:os";
import { join } from "node:path";
var EvalReviewerSchema = external_exports.enum(["claude", "oracle", "empty"]);
var BlankAsUnsetSchema = external_exports.string().optional().transform((value) => value === void 0 || value.trim() === "" ? void 0 : value);
var EvalInputSchema = external_exports.object({
  EVAL_CACHE_DIR: external_exports.string().min(1).default(() => join(tmpdir(), "flight-rules-review-eval")).describe("Where evaluation clones and case workspaces live."),
  EVAL_CASES_DIR: external_exports.string().min(1).default("eval/datasets/planted-bugs/cases").describe("The folder holding one subfolder per planted case."),
  EVAL_CASE_LIMIT: BlankAsUnsetSchema.pipe(external_exports.coerce.number().int().positive().max(500).optional()).describe("Reviews only the first N cases by id; every case when unset."),
  EVAL_REPEATS: external_exports.coerce.number().int().positive().max(10).default(1).describe("How many times each case is reviewed."),
  EVAL_REPEAT_INDEX: BlankAsUnsetSchema.pipe(external_exports.coerce.number().int().min(0).optional()).describe("Runs only this zero-based repeat, so a matrix job can own one repeat of each case."),
  EVAL_MODEL: external_exports.string().min(1).default("claude-opus-5-5"),
  EVAL_MAX_TURNS: external_exports.coerce.number().int().positive().default(100),
  EVAL_JUDGE_MODEL: external_exports.string().min(1).default("claude-sonnet-5-5"),
  EVAL_LINE_WINDOW: external_exports.coerce.number().int().min(0).default(3).describe("How many lines from an issue a finding may anchor and still be offered to the judge."),
  EVAL_REVIEWER: EvalReviewerSchema.default("claude").describe("Who reviews each case: Claude, or a stand-in that reports the planted issues (oracle) or nothing (empty)."),
  EVAL_OUT_DIR: external_exports.string().min(1).default("eval/out").describe("Where the report, transcripts, context directories and judgements are written."),
  EVAL_COST_CAP_USD: BlankAsUnsetSchema.pipe(external_exports.coerce.number().positive().optional()).describe("Stops the run, marked truncated, once the sessions and judge calls so far have cost this much. A session that timed out or ended with no result message reports no cost and is not counted."),
  EVAL_SESSION_TIMEOUT_SECONDS: external_exports.coerce.number().int().positive().default(1800).describe("Wall-clock limit for one review session."),
  EVAL_CLAUDE_BIN: external_exports.string().min(1).default("claude").describe("The Claude Code executable."),
  EVAL_CONTEXT_PATH: external_exports.string().min(1).default("CODE-REVIEW.md").describe("The repository's own review rules file, read at each case's base."),
  EVAL_MAX_CHANGED_LINES: external_exports.coerce.number().int().positive().default(2e4),
  KIT_HOME: external_exports.string().min(1).default("dist").describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  PATH: external_exports.string().optional().describe("Handed to the git commands the case builder runs so they find their helpers."),
  HOME: external_exports.string().optional().describe("Handed to the git commands the case builder runs so they find their configuration.")
});

// src/config/services/eval-environment/eval-environment.ts
var ProcessEvalEnvironment = class {
  evalInput() {
    return EvalInputSchema.parse(process.env);
  }
};

// src/eval/services/eval-command/eval-command.ts
import { mkdirSync as mkdirSync5, writeFileSync as writeFileSync3 } from "node:fs";
import { join as join9, resolve } from "node:path";

// src/eval/schemas/eval-report/eval-report-schema.ts
var EvalReportWireSchema = external_exports.custom((value) => typeof value === "object" && value !== null).transform((report) => ({
  cases: report.cases.map((run) => ({
    dataset: run.dataset,
    case_id: run.caseId,
    run: run.run,
    reviewer: run.reviewer,
    valid: run.valid,
    problems: run.problems,
    usage_limit: run.usageLimit === void 0 ? void 0 : { resets_at: run.usageLimit.resetsAt?.toISOString(), reset_text: run.usageLimit.resetText, limit_type: run.usageLimit.limitType },
    proposed_outcome: run.proposedOutcome,
    score: run.score
  })),
  aggregate: report.aggregate,
  noise_floor: report.noiseFloor.map((floor) => ({
    dataset: floor.dataset,
    repeats: floor.repeats,
    recall: floor.recall,
    mean_case_sd: floor.meanCaseSd
  })),
  invalid_runs: report.invalidRuns,
  meta: {
    reviewer: report.meta.reviewer,
    model: report.meta.model,
    judge_model: report.meta.judgeModel,
    judge_prompt_sha256: report.meta.judgePromptSha256,
    reviewer_prompt_sha256: report.meta.reviewerPromptSha256,
    claude_code_version: report.meta.claudeCodeVersion,
    commit: report.meta.commit,
    truncated: report.meta.truncated,
    stop_reason: report.meta.stopReason
  }
}));

// src/eval/services/case-builder/planted-case-builder.ts
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync as readFileSync2, rmSync } from "node:fs";
import { join as join3 } from "node:path";

// src/eval/services/case-builder/case-builder-errors.ts
var CloneFailedErrorPropsSchema = external_exports.object({ repo: external_exports.string(), detail: external_exports.string() });
var CloneFailedError = class extends Error {
  constructor(props) {
    const { repo, detail } = CloneFailedErrorPropsSchema.parse(props);
    super(`could not clone ${repo}: ${detail}`);
    this.name = "CloneFailedError";
  }
};
var FetchFailedErrorPropsSchema = external_exports.object({ repo: external_exports.string(), detail: external_exports.string() });
var FetchFailedError = class extends Error {
  constructor(props) {
    const { repo, detail } = FetchFailedErrorPropsSchema.parse(props);
    super(`could not fetch ${repo}: ${detail}`);
    this.name = "FetchFailedError";
  }
};
var SourceCommitUnreachableErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), repo: external_exports.string(), sha: external_exports.string() });
var SourceCommitUnreachableError = class extends Error {
  constructor(props) {
    const { caseId, repo, sha } = SourceCommitUnreachableErrorPropsSchema.parse(props);
    super(`case ${caseId}: commit ${sha} is not reachable in ${repo}`);
    this.name = "SourceCommitUnreachableError";
  }
};
var BaseShaMismatchErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), expected: external_exports.string(), actual: external_exports.string() });
var BaseShaMismatchError = class extends Error {
  constructor(props) {
    const { caseId, expected, actual } = BaseShaMismatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: base_sha is ${expected} but the source commit's first parent is ${actual}`);
    this.name = "BaseShaMismatchError";
  }
};
var PatchDoesNotApplyErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), detail: external_exports.string() });
var PatchDoesNotApplyError = class extends Error {
  constructor(props) {
    const { caseId, detail } = PatchDoesNotApplyErrorPropsSchema.parse(props);
    super(`case ${caseId}: plant.patch does not apply: ${detail}`);
    this.name = "PatchDoesNotApplyError";
  }
};
var HeadShaMismatchErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), expected: external_exports.string(), actual: external_exports.string() });
var HeadShaMismatchError = class extends Error {
  constructor(props) {
    const { caseId, expected, actual } = HeadShaMismatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: rebuilt head ${actual} differs from the recorded head_sha ${expected}`);
    this.name = "HeadShaMismatchError";
  }
};
var PlantMarkerInPatchErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), marker: external_exports.string(), line: external_exports.string() });
var PlantMarkerInPatchError = class extends Error {
  constructor(props) {
    const { caseId, marker, line } = PlantMarkerInPatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: plant.patch adds a line containing ${marker}: ${line}`);
    this.name = "PlantMarkerInPatchError";
  }
};
var IssuePathMissingAtHeadErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), issueId: external_exports.string(), path: external_exports.string() });
var IssuePathMissingAtHeadError = class extends Error {
  constructor(props) {
    const { caseId, issueId, path } = IssuePathMissingAtHeadErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on ${path}, which does not exist at head`);
    this.name = "IssuePathMissingAtHeadError";
  }
};
var IssueLineBeyondFileErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), issueId: external_exports.string(), path: external_exports.string(), line: external_exports.number(), lineCount: external_exports.number() });
var IssueLineBeyondFileError = class extends Error {
  constructor(props) {
    const { caseId, issueId, path, line, lineCount } = IssueLineBeyondFileErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on line ${line} of ${path}, which has ${lineCount} lines`);
    this.name = "IssueLineBeyondFileError";
  }
};
var IssuePathUntouchedByPatchErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), issueId: external_exports.string(), path: external_exports.string() });
var IssuePathUntouchedByPatchError = class extends Error {
  constructor(props) {
    const { caseId, issueId, path } = IssuePathUntouchedByPatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on ${path}, which plant.patch does not touch`);
    this.name = "IssuePathUntouchedByPatchError";
  }
};
var IssueAnchorOutsideDiffErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), issueId: external_exports.string(), path: external_exports.string(), line: external_exports.number() });
var IssueAnchorOutsideDiffError = class extends Error {
  constructor(props) {
    const { caseId, issueId, path, line } = IssueAnchorOutsideDiffErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on line ${line} of ${path}, outside every changed hunk of base..head`);
    this.name = "IssueAnchorOutsideDiffError";
  }
};

// src/eval/services/case-builder/diff-build-checks.ts
import { readFileSync } from "node:fs";
import { join as join2 } from "node:path";
var DiffBuildChecks = class _DiffBuildChecks {
  static plantMarker = /\b(BUG|PLANT|TODO)\b/i;
  static newSideOfHunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm;
  verify(request) {
    const caseId = request.plantedCase.eval.id;
    const git = new LocalWorkspaceGit({ cwd: request.workspace });
    const patchedPaths = new Set(git.run(["diff", "--name-only", request.plantedCase.source.commitSha, request.headSha]).split("\n"));
    this.rejectPlantMarkers(caseId, request.patch);
    for (const issue of request.plantedCase.eval.issues) {
      this.verifyIssue({ caseId, issue, git, request, patchedPaths });
    }
  }
  rejectPlantMarkers(caseId, patch) {
    for (const line of patch.split("\n")) {
      const marker = line.startsWith("+") && !line.startsWith("+++") ? _DiffBuildChecks.plantMarker.exec(line) : null;
      if (marker !== null) throw new PlantMarkerInPatchError({ caseId, marker: marker[1], line });
    }
  }
  verifyIssue(context) {
    const { caseId, issue, git, request, patchedPaths } = context;
    const where = { caseId, issueId: issue.id, path: issue.path };
    const lineCount = this.lineCountAtHead(request.workspace, issue.path);
    if (lineCount === null) throw new IssuePathMissingAtHeadError(where);
    if (issue.line > lineCount) throw new IssueLineBeyondFileError({ ...where, line: issue.line, lineCount });
    const missingTest = issue.category === "testing";
    if (!patchedPaths.has(issue.path) && !missingTest) throw new IssuePathUntouchedByPatchError(where);
    if (issue.line > 0 && !this.changedLines(git, request, issue.path).has(issue.line)) {
      throw new IssueAnchorOutsideDiffError({ ...where, line: issue.line });
    }
  }
  lineCountAtHead(workspace, path) {
    let text;
    try {
      text = readFileSync(join2(workspace, path), "utf8");
    } catch {
      return null;
    }
    const lines = text.split("\n");
    return text.endsWith("\n") ? lines.length - 1 : lines.length;
  }
  /** The head-side lines of base..head hunks; a pure deletion counts as the two lines around it, which survive. */
  changedLines(git, request, path) {
    const diff = git.run(["diff", "-U0", request.plantedCase.eval.base_sha, request.headSha, "--", path]);
    const changed = /* @__PURE__ */ new Set();
    for (const hunk of diff.matchAll(_DiffBuildChecks.newSideOfHunk)) {
      const start = Number(hunk[1]);
      const length = hunk[2] === void 0 ? 1 : Number(hunk[2]);
      if (length === 0) {
        changed.add(start);
        changed.add(start + 1);
      }
      for (let line = start; line < start + length; line++) changed.add(line);
    }
    return changed;
  }
};

// src/eval/services/case-builder/planted-case-builder.ts
var CachedClonePlantedCaseBuilderPropsSchema = external_exports.object({
  store: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the cases are read from."),
  cacheDir: external_exports.string().min(1).describe("Holds one blobless clone per source repository and one worktree per case."),
  remoteBaseUrl: external_exports.string().min(1).default("https://github.com/").describe("Prefix of the source repository's clone URL, ending in a slash."),
  gitPassthrough: external_exports.object({ PATH: external_exports.string().optional(), HOME: external_exports.string().optional() }).default({}).describe("The only inherited environment `commit-tree` sees; the rest is fixed so the head is reproducible.")
});
var CachedClonePlantedCaseBuilder = class _CachedClonePlantedCaseBuilder {
  static evalIdentity = { name: "flight-rules-review eval", email: "eval@flight-rules-review.invalid" };
  props;
  buildChecks = new DiffBuildChecks();
  constructor(props) {
    this.props = CachedClonePlantedCaseBuilderPropsSchema.parse(props);
  }
  build(caseId, options = {}) {
    const plantedCase = this.props.store.load(caseId);
    const { repo, base_sha: baseSha } = plantedCase.eval;
    const sourceSha = plantedCase.source.commitSha;
    const patchPath = this.props.store.patchPath(caseId);
    const cache = new LocalWorkspaceGit({ cwd: this.ensureClone(repo) });
    this.requireCommit({ cache, caseId, repo, sha: sourceSha });
    const firstParent = cache.run(["rev-parse", `${sourceSha}^1`]);
    if (firstParent !== baseSha) throw new BaseShaMismatchError({ caseId, expected: baseSha, actual: firstParent });
    const workspace = this.addWorktree(cache, caseId, sourceSha);
    const git = new LocalWorkspaceGit({ cwd: workspace });
    this.applyPatch(git, caseId, patchPath);
    const headSha = this.commitPlantedTree({ git, workspace, cache, sourceSha, baseSha });
    if (!options.record && headSha !== plantedCase.eval.head_sha) {
      throw new HeadShaMismatchError({ caseId, expected: plantedCase.eval.head_sha, actual: headSha });
    }
    git.run(["reset", "--hard", headSha]);
    this.buildChecks.verify({ plantedCase, patch: readFileSync2(patchPath, "utf8"), workspace, headSha });
    if (options.record) this.props.store.recordHeadSha(caseId, headSha);
    return { workspace, baseSha, headSha, pull: plantedCase.pull };
  }
  ensureClone(repo) {
    const cloneDir = join3(this.props.cacheDir, "clones", repo.replace("/", "__"));
    if (!existsSync(join3(cloneDir, ".git"))) {
      mkdirSync(cloneDir, { recursive: true });
      this.cloneInto(repo, cloneDir);
    }
    return cloneDir;
  }
  cloneInto(repo, cloneDir) {
    try {
      execFileSync("git", ["clone", "--filter=blob:none", "--no-checkout", `${this.props.remoteBaseUrl}${repo}`, cloneDir], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (error) {
      throw new CloneFailedError({ repo, detail: error instanceof Error ? error.message : String(error) });
    }
  }
  requireCommit(context) {
    const { cache, caseId, repo, sha } = context;
    if (cache.hasCommit(sha)) return;
    try {
      cache.run(["fetch", "--filter=blob:none", "origin"]);
    } catch (error) {
      throw new FetchFailedError({ repo, detail: error instanceof Error ? error.message : String(error) });
    }
    if (!cache.hasCommit(sha)) throw new SourceCommitUnreachableError({ caseId, repo, sha });
  }
  addWorktree(cache, caseId, sourceSha) {
    const workspace = join3(this.props.cacheDir, "workspaces", caseId);
    rmSync(workspace, { recursive: true, force: true });
    mkdirSync(join3(this.props.cacheDir, "workspaces"), { recursive: true });
    cache.run(["worktree", "prune"]);
    cache.run(["worktree", "add", "--detach", workspace, sourceSha]);
    return workspace;
  }
  applyPatch(git, caseId, patchPath) {
    try {
      git.run(["-c", "core.autocrlf=false", "apply", "--index", patchPath]);
    } catch (error) {
      throw new PatchDoesNotApplyError({ caseId, detail: error instanceof Error ? error.message : String(error) });
    }
  }
  /** Commits the patched tree on the case's base with the source commit's message and a fixed identity and dates. */
  commitPlantedTree(context) {
    const { git, workspace, cache, sourceSha, baseSha } = context;
    const { name, email } = _CachedClonePlantedCaseBuilder.evalIdentity;
    const date = `@${cache.run(["log", "-1", "--format=%ct", sourceSha])} +0000`;
    const { PATH, HOME } = this.props.gitPassthrough;
    const inherited = { ...PATH === void 0 ? {} : { PATH }, ...HOME === void 0 ? {} : { HOME } };
    return execFileSync(
      "git",
      ["-C", workspace, "-c", "commit.gpgSign=false", "commit-tree", "--no-gpg-sign", git.run(["write-tree"]), "-p", baseSha, "-F", "-"],
      {
        encoding: "utf8",
        input: `${cache.run(["log", "-1", "--format=%B", sourceSha])}
`,
        env: { ...inherited, GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_COMMITTER_DATE: date }
      }
    ).trim();
  }
};

// src/eval/services/case-gathering/case-context-gatherer.ts
import { join as join5 } from "node:path";

// src/action-steps/services/historic-gathering/historic-review-context-gatherer.ts
import { mkdirSync as mkdirSync2 } from "node:fs";
import { join as join4 } from "node:path";

// src/action-steps/services/historic-gathering/historic-gather-errors.ts
var HistoricMissingCommitErrorPropsSchema = external_exports.object({ sha: external_exports.string(), role: external_exports.enum(["base", "head"]) });
var HistoricMissingCommitError = class extends Error {
  constructor(props) {
    const { sha, role } = HistoricMissingCommitErrorPropsSchema.parse(props);
    super(`the recorded ${role} commit ${sha} is not in the workspace; clone the repository with its full history`);
    this.name = "HistoricMissingCommitError";
  }
};
var HistoricChecksUnavailableError = class extends Error {
  constructor() {
    super("CI results are not collected when reviewing a recorded head");
    this.name = "HistoricChecksUnavailableError";
  }
};

// src/pull-request/services/git-changes/git-change-set-errors.ts
var UnknownChangeStatusErrorPropsSchema = external_exports.object({ status: external_exports.string(), path: external_exports.string() });
var UnknownChangeStatusError = class extends Error {
  constructor(props) {
    const { status, path } = UnknownChangeStatusErrorPropsSchema.parse(props);
    super(`git reported status ${status} for ${path}, which has no pull request file status`);
    this.name = "UnknownChangeStatusError";
  }
};
var MalformedDiffStatErrorPropsSchema = external_exports.object({ output: external_exports.string() });
var MalformedDiffStatError = class extends Error {
  constructor(props) {
    const { output } = MalformedDiffStatErrorPropsSchema.parse(props);
    super(`unreadable git diff --numstat record: ${JSON.stringify(output)}`);
    this.name = "MalformedDiffStatError";
  }
};

// src/pull-request/services/git-changes/git-change-set.ts
var LocalGitChangeSetPropsSchema = external_exports.object({
  git: external_exports.custom((value) => typeof value === "object" && value !== null)
});
var LocalGitChangeSet = class _LocalGitChangeSet {
  static statuses = { A: "added", D: "removed", M: "modified", T: "modified", R: "renamed", C: "copied" };
  static numstatRecord = /^(\d+|-)\t(\d+|-)\t(.*)$/s;
  props;
  constructor(props) {
    this.props = LocalGitChangeSetPropsSchema.parse(props);
  }
  collect(request) {
    const range = [request.mergeBase, request.headSha];
    const counts = this.lineCounts(this.props.git.run(["diff", "--numstat", "-z", "--find-renames", ...range]));
    const files = this.fileStatuses(this.props.git.run(["diff", "--name-status", "-z", "--find-renames", ...range])).map((file) => {
      const { additions, deletions } = counts.get(file.filename) ?? { additions: 0, deletions: 0 };
      return { ...file, additions, deletions };
    });
    const changedLines = files.reduce((total, file) => total + file.additions + file.deletions, 0);
    return { files, changedLines };
  }
  fileStatuses(output) {
    const tokens = output.split("\0").filter((token) => token !== "");
    const files = [];
    for (let index = 0; index < tokens.length; ) {
      const letter = tokens[index++];
      const moved = letter.startsWith("R") || letter.startsWith("C");
      const previous = moved ? tokens[index++] : void 0;
      const filename = tokens[index++];
      const status = _LocalGitChangeSet.statuses[letter.charAt(0)];
      if (status === void 0) throw new UnknownChangeStatusError({ status: letter, path: filename });
      files.push(previous === void 0 ? { filename, status } : { filename, status, previous_filename: previous });
    }
    return files;
  }
  lineCounts(output) {
    const tokens = output.split("\0").filter((token) => token !== "");
    const counts = /* @__PURE__ */ new Map();
    for (let index = 0; index < tokens.length; ) {
      const token = tokens[index++];
      const record = _LocalGitChangeSet.numstatRecord.exec(token);
      if (record === null) throw new MalformedDiffStatError({ output: token });
      const renamed = record[3] === "";
      if (renamed) index++;
      const path = renamed ? tokens[index++] : record[3];
      counts.set(path, { additions: this.lines(record[1]), deletions: this.lines(record[2]) });
    }
    return counts;
  }
  lines(count) {
    return count === "-" ? 0 : Number(count);
  }
};

// src/action-steps/services/historic-gathering/historic-review-context-gatherer.ts
var GitHistoricReviewContextGathererPropsSchema = external_exports.object({
  workspace: external_exports.string().describe("The repository checked out at the recorded head."),
  baseSha: external_exports.string().describe("The commit the change is reviewed against; also the trusted source of the repository rules."),
  headSha: external_exports.string(),
  repository: external_exports.string().describe("The repository as owner/name."),
  kitHome: external_exports.string().describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  outDir: external_exports.string().describe("Where the `context` directory is written."),
  contextPath: external_exports.string().describe("The repository's own review rules file, read at the base commit."),
  maxChangedLines: external_exports.number().int().positive(),
  title: external_exports.string().describe("The title the reviewer sees in place of a pull request title."),
  body: external_exports.string().nullable().describe("The description the reviewer sees in place of a pull request description.")
});
var GitHistoricReviewContextGatherer = class _GitHistoricReviewContextGatherer {
  static recordedHead = "recorded-head";
  static recordedBase = "recorded-base";
  props;
  constructor(props) {
    this.props = GitHistoricReviewContextGathererPropsSchema.parse(props);
  }
  gather() {
    const { workspace, baseSha, headSha, outDir, maxChangedLines } = this.props;
    const git = new LocalWorkspaceGit({ cwd: workspace });
    this.verifyCheckout(git);
    const contextDir = join4(outDir, "context");
    mkdirSync2(contextDir, { recursive: true });
    const mergeBase = git.run(["merge-base", baseSha, headSha]);
    const changes = new LocalGitChangeSet({ git }).collect({ mergeBase, headSha });
    const gathered = { headSha, baseSha, mergeBase, trustedRef: baseSha, contextDir, prompt: "", schema: {}, charters: [], tierA: [], changedLines: changes.changedLines, incompleteReason: "" };
    if (changes.changedLines > maxChangedLines) return { ...gathered, incompleteReason: this.tooLarge(changes.changedLines) };
    const files = new ReviewerContextFiles({ directory: contextDir });
    const policy = this.writeReviewPolicy(files, changes);
    this.writeChange(files, git, changes, mergeBase);
    this.writeGitHubSubstitutes(files, changes, mergeBase);
    return {
      ...gathered,
      prompt: reviewerPrompt.render({ kitHome: this.props.kitHome, prNumber: 0, repository: this.props.repository, contextDir, trustedRef: baseSha, headSha }),
      schema: strictMode.reviewerSchema(this.props.kitHome),
      charters: policy.charters,
      tierA: policy.tierA
    };
  }
  tooLarge(changedLines) {
    return `the recorded change touches ${changedLines} lines, above the ${this.props.maxChangedLines}-line review limit`;
  }
  verifyCheckout(git) {
    const { baseSha, headSha } = this.props;
    if (git.run(["rev-parse", "HEAD"]) !== headSha) throw new WorkspaceHeadMismatchError({ headSha });
    if (!git.hasCommit(baseSha)) throw new HistoricMissingCommitError({ sha: baseSha, role: "base" });
  }
  writeReviewPolicy(files, changes) {
    const { kitHome, workspace, baseSha, contextPath } = this.props;
    const policy = new FileReviewPolicy({ home: join4(kitHome, "flight-rules") });
    const loaded = policy.load({ paths: changes.files.map((file) => file.filename) });
    const rules = policy.repository({ cwd: workspace, trustedRef: baseSha, contextPath });
    files.writeReviewMaterials(loaded);
    files.writeRepositoryRules({ trustedRef: baseSha, defaultBranch: _GitHistoricReviewContextGatherer.recordedBase, rules });
    return { charters: loaded.charters.map((charter) => charter.id), tierA: loaded.tierA };
  }
  writeChange(files, git, changes, mergeBase) {
    const { headSha } = this.props;
    files.writeDiff(git.run(["diff", "--no-color", "--find-renames", mergeBase, headSha]));
    files.writeHistory(new GitChangeHistory({ git }).collect({ mergeBase, headSha, files: changes.files }));
  }
  writeGitHubSubstitutes(files, changes, mergeBase) {
    const { repository, baseSha, headSha, title, body } = this.props;
    files.writePriorFindings({ commitsSince: "first review of this change", recoveryNotes: [], records: [] });
    files.writeConversation({ issueComments: [], reviews: [] });
    files.writePullRequest({
      repository,
      number: 0,
      url: "",
      title,
      body,
      author: { login: "unknown", id: 0 },
      head: { ref: _GitHistoricReviewContextGatherer.recordedHead, sha: headSha },
      base: { ref: _GitHistoricReviewContextGatherer.recordedBase, sha: baseSha, mergeBase, defaultBranch: _GitHistoricReviewContextGatherer.recordedBase },
      stacked: false,
      changedLines: changes.changedLines,
      files: changes.files.map((file) => ({
        filename: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        previousFilename: file.previous_filename
      }))
    });
    files.writeChecks(checksFile.build(new HistoricChecksUnavailableError(), headSha, (/* @__PURE__ */ new Date()).toISOString()));
    files.writeAuthority({ policyDescription: decisionAuthority.describePolicy({ owners: {}, requireMapping: true }, "unknown"), commenters: [] });
  }
};

// src/eval/services/case-gathering/case-context-gatherer.ts
var GitCaseContextGathererPropsSchema = external_exports.object({
  kitHome: external_exports.string().min(1).describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  outDir: external_exports.string().min(1).describe("Absolute; the reviewer is pointed at the context directory from the case worktree."),
  contextPath: external_exports.string().min(1).describe("The repository's own review rules file, read at each case's base."),
  maxChangedLines: external_exports.number().int().positive()
});
var GitCaseContextGatherer = class {
  props;
  constructor(props) {
    this.props = GitCaseContextGathererPropsSchema.parse(props);
  }
  gather(request) {
    const { plantedCase, built, run } = request;
    return new GitHistoricReviewContextGatherer({
      workspace: built.workspace,
      baseSha: built.baseSha,
      headSha: built.headSha,
      repository: plantedCase.eval.repo,
      kitHome: this.props.kitHome,
      outDir: join5(this.props.outDir, plantedCase.eval.id, String(run)),
      contextPath: this.props.contextPath,
      maxChangedLines: this.props.maxChangedLines,
      title: built.pull.title,
      body: built.pull.body
    }).gather();
  }
};

// src/eval/services/case-store/case-store.ts
import { existsSync as existsSync2, readdirSync, readFileSync as readFileSync3, writeFileSync } from "node:fs";
import { join as join6 } from "node:path";

// node_modules/@good-ground-collective/flight-rules/dist/review-eval.js
var reviewContractVersion = 1;
var reviewSchemaRevision = 1;
var ReviewOutcomeSchema = external_exports.enum(["APPROVED", "CHANGES_NEEDED", "ESCALATE", "INCOMPLETE"]);
var FindingIdSchema = external_exports.string().regex(/^f-[a-f0-9]{10}$/);
var HeadShaSchema = external_exports.string().regex(/^[a-f0-9]{40}$/);
var ReviewPathSchema = external_exports.string().max(400).regex(/^(?!\/)(?!.*\\)(?!.*(?:^|\/)\.{1,2}(?:\/|$))[^\p{Cc}]*$/u);
var TextSchema = external_exports.string().min(1).max(16e3);
var LineTextSchema = external_exports.string().min(1).max(400).regex(/^[^\r\n]+$/);
var PositiveIdSchema = external_exports.number().int().positive().max(Number.MAX_SAFE_INTEGER);
var HttpsUrlSchema = external_exports.url().regex(/^https:\/\//);
var CategorySchema = external_exports.enum([
  "security",
  "correctness",
  "data",
  "deployment",
  "design",
  "testing",
  "performance",
  "readability",
  "docs"
]);
var ActionLabelSchema = external_exports.enum([
  "issue",
  "todo",
  "suggestion",
  "question",
  "chore",
  "nitpick",
  "typo",
  "polish"
]);
var InformationLabelSchema = external_exports.enum(["praise", "note", "thought"]);
var SeveritySchema = external_exports.enum(["critical", "major", "minor", "trivial"]);
var DecisionOptionsSchema = external_exports.array(
  external_exports.strictObject({ id: external_exports.string().regex(/^[a-z][a-z0-9-]{0,79}$/), description: TextSchema })
).min(2);
var findingFields = {
  path: ReviewPathSchema,
  line: external_exports.number().int().nonnegative(),
  start_line: external_exports.number().int().positive().optional(),
  category: CategorySchema.optional(),
  subject: LineTextSchema,
  discussion: TextSchema,
  related_finding_id: FindingIdSchema.optional()
};
var actionFields = {
  ...findingFields,
  label: ActionLabelSchema,
  type: external_exports.enum(["fix", "clarify"]),
  blocking: external_exports.boolean(),
  severity: SeveritySchema,
  details: TextSchema,
  resolved_when: TextSchema
};
var decisionFields = {
  ...actionFields,
  type: external_exports.literal("decide"),
  decision_owner: LineTextSchema,
  decision_options: DecisionOptionsSchema
};
var informationFields = {
  ...findingFields,
  label: InformationLabelSchema,
  blocking: external_exports.literal(false),
  details: TextSchema.optional()
};
var NewFindingSchema = external_exports.union([
  external_exports.strictObject(actionFields),
  external_exports.strictObject(decisionFields),
  external_exports.strictObject(informationFields)
]);
var ActionableFindingSchema = external_exports.union([
  external_exports.strictObject({ ...actionFields, id: FindingIdSchema }),
  external_exports.strictObject({ ...decisionFields, id: FindingIdSchema })
]);
var StoredFindingSchema = external_exports.union([
  ...ActionableFindingSchema.options,
  external_exports.strictObject({ ...informationFields, id: FindingIdSchema })
]);
var ReviewEvidenceSchema = external_exports.discriminatedUnion("kind", [
  external_exports.strictObject({
    kind: external_exports.literal("github_comment"),
    comment_id: PositiveIdSchema,
    url: HttpsUrlSchema
  }),
  external_exports.strictObject({
    kind: external_exports.literal("code"),
    commit_sha: HeadShaSchema,
    path: ReviewPathSchema.min(1),
    line: external_exports.number().int().positive()
  }),
  external_exports.strictObject({ kind: external_exports.literal("commit"), sha: HeadShaSchema }),
  external_exports.strictObject({
    kind: external_exports.literal("check_run"),
    check_run_id: PositiveIdSchema,
    commit_sha: HeadShaSchema
  }),
  external_exports.strictObject({ kind: external_exports.literal("document"), url: HttpsUrlSchema }),
  external_exports.strictObject({
    kind: external_exports.literal("verification"),
    commit_sha: HeadShaSchema,
    command: TextSchema,
    result: external_exports.literal("passed"),
    report_url: HttpsUrlSchema
  }),
  external_exports.strictObject({
    kind: external_exports.literal("thread_resolution"),
    thread_id: external_exports.string().min(1),
    author_id: PositiveIdSchema
  })
]);
var DecisionAnswerSchema = external_exports.strictObject({
  comment_id: PositiveIdSchema,
  author_id: PositiveIdSchema,
  option_id: external_exports.string().min(1)
});
var transitionFields = {
  id: FindingIdSchema,
  reason: TextSchema,
  reply: TextSchema.optional(),
  decision: DecisionAnswerSchema.optional()
};
var PriorFindingSchema = external_exports.union([
  external_exports.strictObject({
    ...transitionFields,
    status: external_exports.literal("resolved"),
    evidence: external_exports.array(ReviewEvidenceSchema).min(1)
  }),
  external_exports.strictObject({
    ...transitionFields,
    status: external_exports.literal("withdrawn"),
    evidence: external_exports.array(ReviewEvidenceSchema).min(1),
    withdrawal_basis: external_exports.enum(["incorrect", "no_longer_applicable", "dismissed"])
  }),
  external_exports.strictObject({
    ...transitionFields,
    status: external_exports.literal("still_open"),
    evidence: external_exports.array(ReviewEvidenceSchema).optional(),
    updated_finding: ActionableFindingSchema.optional()
  })
]);
var reviewFields = {
  contract_version: external_exports.literal(reviewContractVersion),
  schema_revision: external_exports.literal(reviewSchemaRevision),
  head_sha: HeadShaSchema,
  review_complete: external_exports.boolean(),
  incomplete_reason: external_exports.string().max(16e3).optional(),
  summary: TextSchema,
  outcome: ReviewOutcomeSchema,
  outcome_reason: TextSchema,
  remaining_risk: TextSchema,
  extensions: external_exports.record(external_exports.string(), external_exports.json()).optional()
};
var ReviewSchema = external_exports.strictObject({
  ...reviewFields,
  findings: external_exports.array(NewFindingSchema),
  prior_findings: external_exports.array(PriorFindingSchema)
});
var FindingRecordSchema = external_exports.strictObject({
  v: external_exports.literal(reviewContractVersion),
  schema_revision: external_exports.literal(reviewSchemaRevision),
  finding: ActionableFindingSchema,
  status: external_exports.enum(["open", "resolved", "withdrawn"]),
  evidence: external_exports.array(ReviewEvidenceSchema),
  decision: DecisionAnswerSchema.optional()
});
var ReviewStateSchema = external_exports.strictObject({
  v: external_exports.literal(reviewContractVersion),
  schema_revision: external_exports.literal(reviewSchemaRevision),
  sha: HeadShaSchema,
  outcome: ReviewOutcomeSchema,
  records: external_exports.array(
    external_exports.union([
      external_exports.strictObject({
        id: FindingIdSchema,
        status: external_exports.enum(["open", "resolved", "withdrawn"]),
        location: external_exports.union([
          external_exports.strictObject({ kind: external_exports.literal("review_comment"), comment_id: PositiveIdSchema }),
          external_exports.strictObject({ kind: external_exports.literal("review_body"), review_id: PositiveIdSchema })
        ])
      }),
      external_exports.strictObject({
        id: FindingIdSchema,
        status: external_exports.literal("informational"),
        fingerprint: external_exports.string().min(1),
        finding: external_exports.strictObject({ ...informationFields, id: FindingIdSchema }).optional()
      })
    ])
  )
});
var TransportReviewSchema = external_exports.strictObject({
  ...reviewFields,
  findings: external_exports.array(
    external_exports.strictObject({
      ...actionFields,
      type: external_exports.enum(["fix", "clarify", "decide"]).optional(),
      label: external_exports.enum([...ActionLabelSchema.options, ...InformationLabelSchema.options]),
      severity: SeveritySchema.optional(),
      details: TextSchema.optional(),
      resolved_when: TextSchema.optional(),
      decision_owner: LineTextSchema.optional(),
      decision_options: DecisionOptionsSchema.optional()
    })
  ),
  prior_findings: external_exports.array(
    external_exports.strictObject({
      ...transitionFields,
      status: external_exports.enum(["resolved", "still_open", "withdrawn"]),
      evidence: external_exports.array(ReviewEvidenceSchema).optional(),
      withdrawal_basis: external_exports.enum(["incorrect", "no_longer_applicable", "dismissed"]).optional(),
      updated_finding: StoredFindingSchema.optional()
    })
  )
});
var EvalIssueSchema = external_exports.strictObject({
  id: external_exports.string().min(1).describe("Stable within the case; reported in matches and misses."),
  path: ReviewPathSchema,
  start_line: external_exports.number().int().positive().optional(),
  line: external_exports.number().int().nonnegative().describe("Zero marks a file-level issue."),
  category: CategorySchema.optional(),
  severity: SeveritySchema.optional(),
  description: external_exports.string().min(1).describe("What is wrong, in the words a judge compares against.")
}).refine(
  (issue) => issue.start_line === void 0 || issue.line > 0 && issue.start_line <= issue.line,
  {
    message: "start_line must not exceed a positive line anchor; a file-level issue (line 0) has no start_line",
    path: ["start_line"]
  }
);
var EvalCaseSchema = external_exports.strictObject({
  id: external_exports.string().min(1),
  repo: external_exports.string().min(1),
  base_sha: external_exports.string().regex(/^[a-f0-9]{40}$/),
  head_sha: external_exports.string().regex(/^[a-f0-9]{40}$/),
  dataset: external_exports.string().min(1),
  exhaustive: external_exports.boolean().default(false).describe(
    "True only when the issues list is the complete ground truth; enables precision."
  ),
  issues: external_exports.array(EvalIssueSchema)
});
var ReviewEvalScorerPropsSchema = external_exports.strictObject({
  judge: external_exports.custom(
    (value) => typeof value === "object" && value !== null && "judge" in value
  ),
  lineWindow: external_exports.number().int().nonnegative().default(5)
});
var RunMetaSchema = external_exports.strictObject({
  cost_usd: external_exports.number().nonnegative(),
  duration_ms: external_exports.number().nonnegative()
});
var ScoreListSchema = external_exports.array(external_exports.number());
var ReviewEvalScorer = class {
  judge;
  lineWindow;
  constructor(props) {
    const parsed = ReviewEvalScorerPropsSchema.parse(props);
    this.judge = parsed.judge;
    this.lineWindow = parsed.lineWindow;
  }
  async score(evalCase, review, run) {
    const parsedCase = EvalCaseSchema.parse(evalCase);
    const parsedReview = ReviewSchema.parse(review);
    const meta = RunMetaSchema.parse(run);
    const claimed = /* @__PURE__ */ new Set();
    const matches = [];
    const missed = [];
    for (const issue of parsedCase.issues) {
      const match = await this.matchIssue(
        issue,
        parsedReview.findings,
        claimed
      );
      if (match === void 0) {
        missed.push(issue.id);
      } else {
        claimed.add(match.finding_index);
        matches.push(match);
      }
    }
    const actionable = this.actionableIndexes(parsedReview.findings);
    const unmatched = actionable.filter((index) => !claimed.has(index));
    const score = {
      dataset: parsedCase.dataset,
      case_id: parsedCase.id,
      exhaustive: parsedCase.exhaustive,
      issue_count: parsedCase.issues.length,
      matches,
      missed_issue_ids: missed,
      unmatched_finding_indexes: unmatched,
      cost_usd: meta.cost_usd,
      duration_ms: meta.duration_ms
    };
    const recall = this.ratio(matches.length, parsedCase.issues.length);
    if (recall !== void 0) {
      score.recall = recall;
    }
    const precision = this.ratio(matches.length, actionable.length);
    if (parsedCase.exhaustive && precision !== void 0) {
      score.precision = precision;
    }
    return score;
  }
  aggregate(runs) {
    const byCase = /* @__PURE__ */ new Map();
    for (const run of runs) {
      const key = JSON.stringify([run.dataset, run.case_id]);
      byCase.set(key, [...byCase.get(key) ?? [], run]);
    }
    const summaries = [...byCase.values()].map(
      (caseRuns) => this.summarize(caseRuns)
    );
    const matchedAcrossCases = summaries.reduce(
      (sum, entry) => sum + entry.unionMatched,
      0
    );
    const issuesAcrossCases = summaries.reduce(
      (sum, entry) => sum + entry.issueCount,
      0
    );
    return {
      cases: summaries.map((entry) => entry.aggregate),
      overall: {
        runs: runs.length,
        ...this.recallSummary(runs),
        ...this.unionRecall(matchedAcrossCases, issuesAcrossCases),
        ...this.precisionSummary(runs),
        ...this.costSummary(runs)
      }
    };
  }
  summarize(runs) {
    const [first] = runs;
    const matchedIssues = new Set(
      runs.flatMap((run) => run.matches.map((match) => match.issue_id))
    );
    const issueCount = Math.max(...runs.map((run) => run.issue_count));
    return {
      unionMatched: matchedIssues.size,
      issueCount,
      aggregate: {
        dataset: first?.dataset ?? "",
        case_id: first?.case_id ?? "",
        runs: runs.length,
        ...this.recallSummary(runs),
        ...this.unionRecall(matchedIssues.size, issueCount),
        ...this.precisionSummary(runs),
        ...this.costSummary(runs)
      }
    };
  }
  costSummary(runs) {
    if (runs.length === 0) {
      return {};
    }
    return {
      cost_usd: this.summary(runs.map((run) => run.cost_usd)),
      duration_ms: this.summary(runs.map((run) => run.duration_ms))
    };
  }
  recallSummary(runs) {
    const values = runs.flatMap(
      (run) => run.recall === void 0 ? [] : [run.recall]
    );
    return values.length === 0 ? {} : { recall: this.summary(values) };
  }
  unionRecall(matched, issues) {
    const recall = this.ratio(matched, issues);
    return recall === void 0 ? {} : { union_recall: recall };
  }
  precisionSummary(runs) {
    const values = runs.flatMap(
      (run) => run.precision === void 0 ? [] : [run.precision]
    );
    return values.length === 0 ? {} : { precision: this.summary(values) };
  }
  summary(values) {
    const parsed = ScoreListSchema.parse(values);
    const mean = parsed.reduce((sum, value) => sum + value, 0) / parsed.length;
    if (parsed.length < 2) {
      return { mean, stddev: 0 };
    }
    const squares = parsed.reduce((sum, value) => sum + (value - mean) ** 2, 0);
    return { mean, stddev: Math.sqrt(squares / (parsed.length - 1)) };
  }
  ratio(numerator, denominator) {
    return denominator === 0 ? void 0 : numerator / denominator;
  }
  actionableIndexes(findings) {
    return findings.flatMap(
      (finding, index) => "severity" in finding ? [index] : []
    );
  }
  async matchIssue(issue, findings, claimed) {
    const candidates = this.candidatesFor(issue, findings, claimed);
    for (const candidate of candidates) {
      const verdict = await this.judge.judge(issue, candidate.finding);
      if (verdict.same) {
        return {
          issue_id: issue.id,
          finding_index: candidate.index,
          reason: verdict.reason
        };
      }
    }
    return void 0;
  }
  candidatesFor(issue, findings, claimed) {
    const actionable = new Set(this.actionableIndexes(findings));
    const candidates = [];
    findings.forEach((finding, index) => {
      if (!actionable.has(index) || claimed.has(index) || finding.path !== issue.path) {
        return;
      }
      const distance = this.distance(issue, finding);
      if (distance <= this.lineWindow || finding.line === 0) {
        candidates.push({ index, finding, distance });
      }
    });
    return candidates.sort(
      (a, b) => a.distance - b.distance || a.index - b.index
    );
  }
  distance(issue, finding) {
    if (issue.line === 0) {
      return 0;
    }
    if (finding.line === 0) {
      return Number.MAX_SAFE_INTEGER;
    }
    const issueStart = issue.start_line ?? issue.line;
    const findingStart = finding.start_line ?? finding.line;
    return Math.max(0, findingStart - issue.line, issueStart - finding.line);
  }
};

// src/eval/schemas/planted-case/planted-case-schema.ts
var PlantedSourceSchema = external_exports.strictObject({
  commit_sha: external_exports.string().regex(/^[0-9a-f]{40}$/).describe("The public commit C the bug is planted on; its first parent is the review base."),
  pull_number: external_exports.number().int().positive().optional().describe("The pull request C was merged from, when it has one."),
  license: external_exports.string().min(1).describe("The SPDX identifier of the source repository's license as of C.")
}).transform(({ commit_sha, pull_number, license }) => ({ commitSha: commit_sha, pullNumber: pull_number, license }));
var PlantSchema = external_exports.strictObject({
  patch: external_exports.string().regex(/^[^/\\]+$/).refine((name) => name !== "." && name !== "..").describe("The name of the patch file beside case.json; a bare file name, so it cannot leave the case directory."),
  classes: external_exports.array(external_exports.string().min(1)).min(1).describe("The bug classes the patch plants, such as `swallowed-error`.")
});
var PullSchema = external_exports.strictObject({
  title: external_exports.string().min(1).describe("The pull request title the reviewer is shown."),
  body: external_exports.string().describe("The pull request body the reviewer is shown.")
});
var PlantedCaseSchema = external_exports.strictObject({
  eval: EvalCaseSchema,
  source: PlantedSourceSchema,
  plant: PlantSchema,
  pull: PullSchema
});
var PlantedCaseJsonSchema = external_exports.string().transform((text, context) => {
  try {
    return JSON.parse(text);
  } catch {
    context.issues.push({ code: "custom", message: "case.json is not valid JSON", input: text });
    return external_exports.NEVER;
  }
}).pipe(PlantedCaseSchema);

// src/eval/services/case-store/case-store-errors.ts
var UnknownCaseErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), directory: external_exports.string() });
var UnknownCaseError = class extends Error {
  constructor(props) {
    const { caseId, directory } = UnknownCaseErrorPropsSchema.parse(props);
    super(`no case ${caseId} under ${directory}`);
    this.name = "UnknownCaseError";
  }
};
var CaseManifestInvalidErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), detail: external_exports.string() });
var CaseManifestInvalidError = class extends Error {
  constructor(props) {
    const { caseId, detail } = CaseManifestInvalidErrorPropsSchema.parse(props);
    super(`case ${caseId} has an invalid case.json: ${detail}`);
    this.name = "CaseManifestInvalidError";
  }
};
var CaseIdMismatchErrorPropsSchema = external_exports.object({ directoryName: external_exports.string(), caseId: external_exports.string() });
var CaseIdMismatchError = class extends Error {
  constructor(props) {
    const { directoryName, caseId } = CaseIdMismatchErrorPropsSchema.parse(props);
    super(`case directory ${directoryName} declares the id ${caseId}`);
    this.name = "CaseIdMismatchError";
  }
};
var HeadShaFieldMissingErrorPropsSchema = external_exports.object({ caseId: external_exports.string() });
var HeadShaFieldMissingError = class extends Error {
  constructor(props) {
    const { caseId } = HeadShaFieldMissingErrorPropsSchema.parse(props);
    super(`case ${caseId} must contain exactly one head_sha field to record into`);
    this.name = "HeadShaFieldMissingError";
  }
};

// src/eval/services/case-store/case-store.ts
var DirectoryCaseStorePropsSchema = external_exports.object({
  directory: external_exports.string().min(1).describe("The folder holding one subfolder per case.")
});
var DirectoryCaseStore = class _DirectoryCaseStore {
  static headShaField = /("head_sha"\s*:\s*")[^"]*(")/g;
  props;
  constructor(props) {
    this.props = DirectoryCaseStorePropsSchema.parse(props);
  }
  ids() {
    return readdirSync(this.props.directory, { withFileTypes: true }).filter((entry) => entry.isDirectory() && existsSync2(this.manifestPath(entry.name))).map((entry) => entry.name).sort();
  }
  load(caseId) {
    const manifestPath = this.manifestPath(caseId);
    if (!existsSync2(manifestPath)) throw new UnknownCaseError({ caseId, directory: this.props.directory });
    const parsed = PlantedCaseJsonSchema.safeParse(readFileSync3(manifestPath, "utf8"));
    if (!parsed.success) throw new CaseManifestInvalidError({ caseId, detail: external_exports.prettifyError(parsed.error) });
    if (parsed.data.eval.id !== caseId) throw new CaseIdMismatchError({ directoryName: caseId, caseId: parsed.data.eval.id });
    return parsed.data;
  }
  patchPath(caseId) {
    return join6(this.props.directory, caseId, this.load(caseId).plant.patch);
  }
  recordHeadSha(caseId, headSha) {
    const manifestPath = this.manifestPath(caseId);
    const text = readFileSync3(manifestPath, "utf8");
    if ((text.match(_DirectoryCaseStore.headShaField) ?? []).length !== 1) throw new HeadShaFieldMissingError({ caseId });
    writeFileSync(manifestPath, text.replace(_DirectoryCaseStore.headShaField, `$1${headSha}$2`));
  }
  manifestPath(caseId) {
    return join6(this.props.directory, caseId, "case.json");
  }
};

// src/eval/services/claude-process/claude-process.ts
import { execFile } from "node:child_process";

// src/eval/services/claude-process/claude-process-errors.ts
var ClaudeBinaryUnavailableErrorPropsSchema = external_exports.object({ claudeBin: external_exports.string(), detail: external_exports.string() });
var ClaudeBinaryUnavailableError = class extends Error {
  constructor(props) {
    const { claudeBin, detail } = ClaudeBinaryUnavailableErrorPropsSchema.parse(props);
    super(`could not start ${claudeBin}: ${detail}`);
    this.name = "ClaudeBinaryUnavailableError";
  }
};

// src/eval/services/claude-process/claude-process.ts
var ClaudeRunRequestSchema = external_exports.object({
  args: external_exports.array(external_exports.string()),
  stdin: external_exports.string().describe("The prompt, sent on standard input so no variadic option can take it for a value."),
  cwd: external_exports.string().optional(),
  timeoutMs: external_exports.number().int().positive().optional().describe("Wall-clock limit; the process is interrupted with SIGINT when it passes.")
});
var ExecFileClaudeProcessPropsSchema = external_exports.object({
  claudeBin: external_exports.string().min(1).describe("The Claude Code executable, by name on PATH or by path.")
});
var ExecFileClaudeProcess = class _ExecFileClaudeProcess {
  static maxBufferBytes = 512 * 1024 * 1024;
  props;
  constructor(props) {
    this.props = ExecFileClaudeProcessPropsSchema.parse(props);
  }
  run(request) {
    const { args, stdin, cwd, timeoutMs } = ClaudeRunRequestSchema.parse(request);
    const { claudeBin } = this.props;
    return new Promise((resolve2, reject) => {
      const child = execFile(
        claudeBin,
        args,
        { cwd, timeout: timeoutMs, killSignal: "SIGINT", encoding: "utf8", maxBuffer: _ExecFileClaudeProcess.maxBufferBytes },
        (error, stdout) => {
          if (error !== null && error.code === "ENOENT") {
            reject(new ClaudeBinaryUnavailableError({ claudeBin, detail: error.message }));
            return;
          }
          resolve2({ stdout, timedOut: error !== null && error.killed === true && error.signal === "SIGINT" });
        }
      );
      child.stdin?.on("error", () => void 0);
      child.stdin?.end(stdin);
    });
  }
};

// src/eval/services/claude-session/claude-cli-session.ts
import { mkdirSync as mkdirSync3, writeFileSync as writeFileSync2 } from "node:fs";
import { join as join7 } from "node:path";

// src/eval/schemas/stream-transcript/stream-transcript-schema.ts
var StreamTranscriptSchema = external_exports.string().transform(
  (text) => text.split("\n").filter((line) => line.trim() !== "").flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  })
);

// src/review/result/models/reviewer-session/reviewer-session.ts
var REVIEWER_ALLOWED_TOOLS = ["Read", "Glob", "Grep"];
var REVIEWER_DISALLOWED_TOOLS = ["Bash", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch", "Task"];

// src/eval/services/claude-session/claude-cli-session.ts
var ReviewerSessionRequestSchema = external_exports.object({
  caseId: external_exports.string().min(1),
  run: external_exports.number().int().min(0),
  workspace: external_exports.string().min(1).describe("The case worktree the session runs from."),
  contextDir: external_exports.string().min(1).describe("The directory the reviewer reads its context from, added to the session."),
  prompt: external_exports.string().min(1),
  schema: external_exports.record(external_exports.string(), external_exports.unknown()).describe("The JSON Schema the structured review must satisfy.")
});
var ClaudeCliSessionPropsSchema = external_exports.object({
  claudeBin: external_exports.string().min(1),
  model: external_exports.string().min(1),
  maxTurns: external_exports.number().int().positive(),
  timeoutMs: external_exports.number().int().positive().describe("Wall-clock limit for one session."),
  outDir: external_exports.string().min(1).describe("Holds `<case>/<run>/execution.json` for every session.")
});
var ClaudeCliSession = class {
  props;
  constructor(props) {
    this.props = ClaudeCliSessionPropsSchema.parse(props);
  }
  async run(request) {
    const { caseId, run, workspace, contextDir, prompt, schema } = ReviewerSessionRequestSchema.parse(request);
    const { claudeBin, model, maxTurns, timeoutMs, outDir } = this.props;
    const output = await new ExecFileClaudeProcess({ claudeBin }).run({
      args: [
        "-p",
        "--output-format",
        "stream-json",
        "--verbose",
        "--model",
        model,
        "--max-turns",
        String(maxTurns),
        "--add-dir",
        contextDir,
        "--json-schema",
        JSON.stringify(schema),
        "--allowed-tools",
        REVIEWER_ALLOWED_TOOLS.join(","),
        "--disallowed-tools",
        REVIEWER_DISALLOWED_TOOLS.join(","),
        "--setting-sources",
        "project,local"
      ],
      stdin: prompt,
      cwd: workspace,
      timeoutMs
    });
    const runDir = join7(outDir, caseId, String(run));
    mkdirSync3(runDir, { recursive: true });
    const executionFile = join7(runDir, "execution.json");
    writeFileSync2(executionFile, JSON.stringify(StreamTranscriptSchema.parse(output.stdout)));
    return { executionFile, timedOut: output.timedOut };
  }
};

// src/review/result/models/usage-limit/usage-limit.ts
var UsageLimitSchema = external_exports.object({
  resetsAt: external_exports.date().optional().describe("When the limit resets, when Claude Code reported a timestamp."),
  resetText: external_exports.string().optional().describe("The reset time as Claude Code worded it, used when no timestamp was reported (for example `3pm (UTC)`)."),
  limitType: external_exports.string().optional().describe("Which subscription limit was hit, as Claude Code names it (`five_hour`, `seven_day`, `seven_day_opus`, ...).")
});

// src/eval/services/judge/judge-errors.ts
var JudgeFailedErrorPropsSchema = external_exports.object({ issueId: external_exports.string(), detail: external_exports.string() });
var JudgeFailedError = class extends Error {
  constructor(props) {
    const { issueId, detail } = JudgeFailedErrorPropsSchema.parse(props);
    super(`the judge gave no verdict for issue ${issueId}: ${detail}`);
    this.name = "JudgeFailedError";
  }
};
var JudgeUsageLimitErrorPropsSchema = external_exports.object({ issueId: external_exports.string(), usageLimit: UsageLimitSchema });
var JudgeUsageLimitError = class extends Error {
  usageLimit;
  constructor(props) {
    const { issueId, usageLimit } = JudgeUsageLimitErrorPropsSchema.parse(props);
    super(`the judge hit the Claude usage limit while judging issue ${issueId}`);
    this.name = "JudgeUsageLimitError";
    this.usageLimit = usageLimit;
  }
};

// src/eval/services/noise-floor/noise-floor.ts
var RecallNoiseFloor = class {
  compute(observations) {
    const datasets = [...new Set(observations.map((observation) => observation.dataset))].sort();
    return datasets.map((dataset) => this.forDataset(dataset, observations.filter((observation) => observation.dataset === dataset)));
  }
  forDataset(dataset, observations) {
    const perRepeat = this.group(observations, (observation) => String(observation.run)).map((runs) => this.mean(runs.map((run) => run.recall)));
    const perCaseSd = this.group(observations, (observation) => observation.caseId).map((runs) => this.sampleSd(runs.map((run) => run.recall))).filter((sd2) => sd2 !== void 0);
    const sd = this.sampleSd(perRepeat);
    const meanCaseSd = perCaseSd.length === 0 ? void 0 : this.mean(perCaseSd);
    return {
      dataset,
      repeats: perRepeat.length,
      recall: { mean: this.mean(perRepeat), ...sd === void 0 ? {} : { sd }, min: Math.min(...perRepeat), max: Math.max(...perRepeat) },
      ...meanCaseSd === void 0 ? {} : { meanCaseSd }
    };
  }
  group(observations, keyOf) {
    const groups = /* @__PURE__ */ new Map();
    for (const observation of observations) {
      const key = keyOf(observation);
      groups.set(key, [...groups.get(key) ?? [], observation]);
    }
    return [...groups.values()];
  }
  mean(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }
  sampleSd(values) {
    if (values.length < 2) return void 0;
    const mean = this.mean(values);
    return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
  }
};
var noiseFloor = new RecallNoiseFloor();

// src/eval/services/eval-runner/offline-eval-runner.ts
var OfflineEvalRunnerPropsSchema = external_exports.object({
  store: external_exports.custom((value) => typeof value === "object" && value !== null).describe("The cases to review."),
  builder: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Rebuilds each case's head."),
  gatherer: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Writes each review's context from git."),
  source: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Who reviews each case."),
  judge: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Decides whether a finding describes a planted issue."),
  lineWindow: external_exports.number().int().min(0).describe("How close to an issue a finding must anchor to be offered to the judge."),
  runs: external_exports.array(external_exports.number().int().min(0)).min(1).describe("The zero-based repeats to run, in order."),
  caseLimit: external_exports.number().int().positive().optional().describe("Reviews only the first N cases by id."),
  costCapUsd: external_exports.number().positive().optional().describe("No new review starts once the sessions and judge calls so far have cost this much. A session that timed out or ended with no result message reports no cost and is not counted."),
  meta: external_exports.custom((value) => typeof value === "object" && value !== null).describe("What the run was configured with.")
});
var OfflineEvalRunner = class {
  props;
  scorer;
  built = /* @__PURE__ */ new Map();
  constructor(props) {
    this.props = OfflineEvalRunnerPropsSchema.parse(props);
    this.scorer = new ReviewEvalScorer({ judge: this.props.judge, lineWindow: this.props.lineWindow });
  }
  async run() {
    const caseIds = this.props.store.ids().slice(0, this.props.caseLimit);
    const cases = [];
    let costUsd = 0;
    let stopReason;
    for (const run of this.props.runs) {
      for (const caseId of caseIds) {
        if (stopReason === void 0 && this.props.costCapUsd !== void 0 && costUsd + this.props.judge.spentUsd() >= this.props.costCapUsd) stopReason = "cost-cap";
        if (stopReason !== void 0) break;
        const outcome = await this.review(caseId, run);
        cases.push(outcome.entry);
        costUsd += outcome.costUsd;
        if (outcome.entry.usageLimit !== void 0) stopReason = "usage-limit";
      }
      if (stopReason !== void 0) break;
    }
    return this.report(cases, stopReason);
  }
  async review(caseId, run) {
    const plantedCase = this.props.store.load(caseId);
    const built = this.built.get(caseId) ?? this.props.builder.build(caseId);
    this.built.set(caseId, built);
    const base = { dataset: plantedCase.eval.dataset, caseId, run, reviewer: this.props.source.reviewer };
    const gathered = this.props.gatherer.gather({ plantedCase, built, run });
    if (gathered.incompleteReason !== "") return { entry: { ...base, valid: false, problems: [gathered.incompleteReason] }, costUsd: 0 };
    const attempt = await this.props.source.obtain({ plantedCase, built, gathered, run });
    if (!attempt.valid) return { entry: this.invalid(base, attempt.problems, attempt.usageLimit), costUsd: attempt.costUsd ?? 0 };
    try {
      const score = await this.scorer.score(plantedCase.eval, attempt.review, { cost_usd: attempt.costUsd, duration_ms: attempt.durationMs });
      return { entry: { ...base, valid: true, problems: [], proposedOutcome: attempt.review.outcome, score }, costUsd: attempt.costUsd };
    } catch (error) {
      if (error instanceof JudgeUsageLimitError) return { entry: this.invalid(base, [error.message], error.usageLimit), costUsd: attempt.costUsd };
      if (error instanceof JudgeFailedError) return { entry: this.invalid(base, [error.message], void 0), costUsd: attempt.costUsd };
      throw error;
    }
  }
  invalid(base, problems, usageLimit) {
    if (usageLimit === void 0) return { ...base, valid: false, problems };
    return {
      ...base,
      valid: false,
      problems,
      usageLimit
    };
  }
  report(cases, stopReason) {
    const scored = cases.flatMap((entry) => entry.valid && entry.score !== void 0 ? [entry.score] : []);
    const datasets = [...new Set(scored.map((score) => score.dataset))].sort();
    const aggregate = {};
    for (const dataset of datasets) aggregate[dataset] = this.scorer.aggregate(scored.filter((score) => score.dataset === dataset));
    const observations = cases.flatMap(
      (entry) => entry.score?.recall === void 0 ? [] : [{ dataset: entry.dataset, caseId: entry.caseId, run: entry.run, recall: entry.score.recall }]
    );
    return {
      cases,
      aggregate,
      noiseFloor: noiseFloor.compute(observations),
      invalidRuns: cases.filter((entry) => !entry.valid).length,
      meta: { ...this.props.meta, truncated: stopReason !== void 0, ...stopReason === void 0 ? {} : { stopReason } }
    };
  }
};

// src/eval/services/judge/claude-cli-judge.ts
import { readFileSync as readFileSync4 } from "node:fs";
import { join as join8 } from "node:path";
var JudgeVerdictSchema = external_exports.object({ same: external_exports.boolean(), reason: external_exports.string() });
var JudgeEnvelopeSchema = external_exports.string().transform((text, context) => {
  try {
    return external_exports.record(external_exports.string(), external_exports.unknown()).parse(JSON.parse(text));
  } catch {
    context.issues.push({ code: "custom", message: "the judge printed no JSON result", input: text });
    return external_exports.NEVER;
  }
});
var ClaudeCliJudgePropsSchema = external_exports.object({
  claudeBin: external_exports.string().min(1),
  model: external_exports.string().min(1),
  kitHome: external_exports.string().min(1).describe("The directory holding `prompts/judge.md`."),
  maxTurns: external_exports.number().int().positive().default(5).describe("A small budget: the judge answers from the quoted text and reads nothing."),
  timeoutMs: external_exports.number().int().positive().default(18e4)
});
var ClaudeCliJudge = class _ClaudeCliJudge {
  static verdictSchema = {
    type: "object",
    properties: { same: { type: "boolean" }, reason: { type: "string" } },
    required: ["same", "reason"],
    additionalProperties: false
  };
  props;
  spent = 0;
  constructor(props) {
    this.props = ClaudeCliJudgePropsSchema.parse(props);
  }
  spentUsd() {
    return this.spent;
  }
  async judge(issue, finding) {
    const { claudeBin, model, maxTurns, timeoutMs } = this.props;
    const output = await new ExecFileClaudeProcess({ claudeBin }).run({
      args: [
        "-p",
        "--output-format",
        "json",
        "--model",
        model,
        "--max-turns",
        String(maxTurns),
        "--json-schema",
        JSON.stringify(_ClaudeCliJudge.verdictSchema),
        "--tools",
        "",
        "--disallowed-tools",
        [...REVIEWER_ALLOWED_TOOLS, ...REVIEWER_DISALLOWED_TOOLS].join(","),
        "--setting-sources",
        "project,local"
      ],
      stdin: this.prompt(issue, finding),
      timeoutMs
    });
    if (output.timedOut) throw new JudgeFailedError({ issueId: issue.id, detail: "the judge call outlived its wall-clock limit" });
    const envelope = JudgeEnvelopeSchema.safeParse(output.stdout);
    if (!envelope.success) throw new JudgeFailedError({ issueId: issue.id, detail: "the judge printed no JSON result" });
    const cost = external_exports.number().nonnegative().safeParse(envelope.data.total_cost_usd);
    if (cost.success) this.spent += cost.data;
    const usageLimit = usageLimitDetector.detect([envelope.data]);
    if (usageLimit !== void 0) throw new JudgeUsageLimitError({ issueId: issue.id, usageLimit });
    const verdict = JudgeVerdictSchema.safeParse(envelope.data.structured_output);
    if (!verdict.success) throw new JudgeFailedError({ issueId: issue.id, detail: "the judge returned no {same, reason} output" });
    return verdict.data;
  }
  prompt(issue, finding) {
    const quotedIssue = { id: issue.id, path: issue.path, start_line: issue.start_line, line: issue.line, description: issue.description };
    const quotedFinding = {
      path: finding.path,
      start_line: finding.start_line,
      line: finding.line,
      subject: finding.subject,
      discussion: finding.discussion,
      details: finding.details
    };
    return readFileSync4(join8(this.props.kitHome, "prompts", "judge.md"), "utf8").replace(/\{\{(ISSUE|FINDING)\}\}/g, (_marker, name) => JSON.stringify(name === "ISSUE" ? quotedIssue : quotedFinding, null, 2));
  }
};

// src/eval/services/judge/recording-judge.ts
import { appendFileSync, mkdirSync as mkdirSync4 } from "node:fs";
import { dirname } from "node:path";

// src/eval/schemas/judgement-line/judgement-line-schema.ts
var JudgementLineWireSchema = external_exports.object({
  issueId: external_exports.string(),
  issuePath: external_exports.string(),
  issueLine: external_exports.number(),
  findingPath: external_exports.string(),
  findingLine: external_exports.number(),
  findingSubject: external_exports.string(),
  same: external_exports.boolean(),
  reason: external_exports.string()
}).transform((line) => ({
  issue_id: line.issueId,
  issue_path: line.issuePath,
  issue_line: line.issueLine,
  finding_path: line.findingPath,
  finding_line: line.findingLine,
  finding_subject: line.findingSubject,
  same: line.same,
  reason: line.reason
}));

// src/eval/services/judge/recording-judge.ts
var RecordingJudgePropsSchema = external_exports.object({
  judge: external_exports.custom((value) => typeof value === "object" && value !== null).describe("The judge whose verdicts are kept."),
  file: external_exports.string().min(1).describe("The JSON Lines file every verdict is appended to.")
});
var RecordingJudge = class {
  props;
  constructor(props) {
    this.props = RecordingJudgePropsSchema.parse(props);
  }
  spentUsd() {
    return this.props.judge.spentUsd();
  }
  async judge(issue, finding) {
    const verdict = await this.props.judge.judge(issue, finding);
    mkdirSync4(dirname(this.props.file), { recursive: true });
    const line = JudgementLineWireSchema.parse({
      issueId: issue.id,
      issuePath: issue.path,
      issueLine: issue.line,
      findingPath: finding.path,
      findingLine: finding.line,
      findingSubject: finding.subject,
      same: verdict.same,
      reason: verdict.reason
    });
    appendFileSync(this.props.file, `${JSON.stringify(line)}
`);
    return verdict;
  }
};

// src/eval/services/prompt-digest/prompt-digest.ts
import { createHash } from "node:crypto";
import { readFileSync as readFileSync5 } from "node:fs";
var Sha256PromptDigest = class {
  sha256(file) {
    return createHash("sha256").update(readFileSync5(file)).digest("hex");
  }
};
var promptDigest = new Sha256PromptDigest();

// src/eval/services/review-sources/claude-review-source.ts
var ClaudeReviewSourcePropsSchema = external_exports.object({
  session: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Runs the reviewer on a case.")
});
var ClaudeReviewSource = class {
  reviewer = "claude";
  props;
  constructor(props) {
    this.props = ClaudeReviewSourcePropsSchema.parse(props);
  }
  async obtain(request) {
    const { plantedCase, built, gathered, run } = request;
    const session = await this.props.session.run({
      caseId: plantedCase.eval.id,
      run,
      workspace: built.workspace,
      contextDir: gathered.contextDir,
      prompt: gathered.prompt,
      schema: gathered.schema
    });
    const execution = transcriptReader.read(session.executionFile);
    if (!execution.ok) {
      const reason = session.timedOut ? "the review session outlived its wall-clock limit" : execution.reason;
      const failure = { valid: false, problems: [reason], costUsd: execution.totalCostUsd };
      return execution.usageLimit === void 0 ? failure : { ...failure, usageLimit: execution.usageLimit };
    }
    try {
      const validated = reviewValidator.validate({ output: execution.output, openFindingIds: [], tierA: gathered.tierA, charters: gathered.charters });
      if (validated.problems.length > 0) return { valid: false, problems: validated.problems, costUsd: execution.totalCostUsd };
      return { valid: true, review: validated.review, costUsd: execution.totalCostUsd ?? 0, durationMs: execution.durationMs ?? 0 };
    } catch (error) {
      if (!(error instanceof ZodError)) throw error;
      return { valid: false, problems: [`the review result was rejected: ${error.message}`], costUsd: execution.totalCostUsd };
    }
  }
};

// src/eval/services/review-sources/empty-review-source.ts
var EmptyReviewSource = class {
  reviewer = "empty";
  async obtain(request) {
    const review = {
      contract_version: 1,
      schema_revision: 1,
      head_sha: request.built.headSha,
      summary: "The empty reviewer reports nothing.",
      outcome: "APPROVED",
      outcome_reason: "The empty reviewer reports no findings.",
      review_complete: true,
      remaining_risk: "Everything: nothing was reviewed.",
      findings: [],
      prior_findings: []
    };
    return { valid: true, review, costUsd: 0, durationMs: 0 };
  }
};

// src/eval/services/review-sources/oracle-review-source.ts
var OracleReviewSource = class _OracleReviewSource {
  static subjectLimit = 400;
  reviewer = "oracle";
  async obtain(request) {
    const { issues } = request.plantedCase.eval;
    const review = reviewContract.parse({
      contract_version: 1,
      schema_revision: 1,
      head_sha: request.built.headSha,
      summary: "The oracle reviewer reports every planted issue.",
      outcome: issues.length === 0 ? "APPROVED" : "CHANGES_NEEDED",
      outcome_reason: "The oracle reports each planted issue as a blocking finding.",
      review_complete: true,
      remaining_risk: "Only the planted issues are reported.",
      findings: issues.map((issue) => this.finding(issue)),
      prior_findings: []
    });
    return { valid: true, review, costUsd: 0, durationMs: 0 };
  }
  finding(issue) {
    return {
      label: "issue",
      type: "fix",
      blocking: true,
      severity: issue.severity ?? "major",
      path: issue.path,
      line: issue.line,
      start_line: issue.start_line,
      category: issue.category,
      subject: (issue.description.split("\n")[0] ?? "").slice(0, _OracleReviewSource.subjectLimit),
      discussion: issue.description,
      details: issue.description,
      resolved_when: "The defect described in this finding is fixed."
    };
  }
};

// src/eval/services/eval-command/eval-command.ts
var EnvironmentEvalCommandPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the evaluation's inputs come from.")
});
var EnvironmentEvalCommand = class {
  props;
  constructor(props) {
    this.props = EnvironmentEvalCommandPropsSchema.parse(props);
  }
  async run() {
    const input = this.props.environment.evalInput();
    const outDir = resolve(input.EVAL_OUT_DIR);
    const kitHome = resolve(input.KIT_HOME);
    const claudeBin = input.EVAL_CLAUDE_BIN;
    mkdirSync5(outDir, { recursive: true });
    const store = new DirectoryCaseStore({ directory: resolve(input.EVAL_CASES_DIR) });
    const claudeVersion = (await new ExecFileClaudeProcess({ claudeBin }).run({ args: ["--version"], stdin: "", timeoutMs: 3e4 })).stdout.trim();
    const runner = new OfflineEvalRunner({
      store,
      builder: new CachedClonePlantedCaseBuilder({ store, cacheDir: resolve(input.EVAL_CACHE_DIR) }),
      gatherer: new GitCaseContextGatherer({ kitHome, outDir, contextPath: input.EVAL_CONTEXT_PATH, maxChangedLines: input.EVAL_MAX_CHANGED_LINES }),
      source: this.source(input, outDir),
      judge: new RecordingJudge({
        judge: new ClaudeCliJudge({ claudeBin, model: input.EVAL_JUDGE_MODEL, kitHome }),
        file: join9(outDir, "judgements.jsonl")
      }),
      lineWindow: input.EVAL_LINE_WINDOW,
      runs: input.EVAL_REPEAT_INDEX === void 0 ? Array.from({ length: input.EVAL_REPEATS }, (_, run) => run) : [input.EVAL_REPEAT_INDEX],
      caseLimit: input.EVAL_CASE_LIMIT,
      costCapUsd: input.EVAL_COST_CAP_USD,
      meta: {
        reviewer: input.EVAL_REVIEWER,
        model: input.EVAL_MODEL,
        judgeModel: input.EVAL_JUDGE_MODEL,
        judgePromptSha256: promptDigest.sha256(join9(kitHome, "prompts", "judge.md")),
        reviewerPromptSha256: promptDigest.sha256(join9(kitHome, "prompts", "reviewer.md")),
        claudeCodeVersion: claudeVersion,
        commit: new LocalWorkspaceGit({ cwd: process.cwd() }).run(["rev-parse", "HEAD"])
      }
    });
    const report = await runner.run();
    writeFileSync3(join9(outDir, "eval-report.json"), `${JSON.stringify(EvalReportWireSchema.parse(report), null, 2)}
`);
    process.stdout.write(this.summary(report, join9(outDir, "eval-report.json")));
    return report.meta.stopReason === "usage-limit" ? 1 : 0;
  }
  source(input, outDir) {
    if (input.EVAL_REVIEWER === "oracle") return new OracleReviewSource();
    if (input.EVAL_REVIEWER === "empty") return new EmptyReviewSource();
    return new ClaudeReviewSource({
      session: new ClaudeCliSession({
        claudeBin: input.EVAL_CLAUDE_BIN,
        model: input.EVAL_MODEL,
        maxTurns: input.EVAL_MAX_TURNS,
        timeoutMs: input.EVAL_SESSION_TIMEOUT_SECONDS * 1e3,
        outDir
      })
    });
  }
  summary(report, file) {
    const reasons = report.meta.stopReason === void 0 ? "" : ` (stopped: ${report.meta.stopReason})`;
    return `Reviewed ${report.cases.length} runs, ${report.invalidRuns} invalid${reasons}. Report: ${file}
`;
  }
};

// src/eval.ts
process.exit(await new EnvironmentEvalCommand({ environment: new ProcessEvalEnvironment() }).run());
