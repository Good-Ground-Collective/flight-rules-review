import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);
import {
  PassPlanSchema,
  ReviewLensSchema,
  external_exports
} from "./chunk-4MJVQU6B.mjs";

// src/action-steps/services/context-gathering/change-history.ts
var GitChangeHistoryPropsSchema = external_exports.object({
  git: external_exports.custom((value) => typeof value === "object" && value !== null)
});
var GitChangeHistory = class _GitChangeHistory {
  static maxFiles = 200;
  props;
  constructor(props) {
    this.props = GitChangeHistoryPropsSchema.parse(props);
  }
  collect(request) {
    const { git } = this.props;
    const { mergeBase, headSha } = request;
    const commitLog = git.run(["log", "--no-color", "--stat", "--format=commit %H%nAuthor: %an%nDate: %ad%n%n%B", `${mergeBase}..${headSha}`]);
    const files = request.files.filter((file) => file.status !== "added").slice(0, _GitChangeHistory.maxFiles).map((file) => {
      const path = file.previous_filename ?? file.filename;
      return { path, log: this.fileLog(path, mergeBase) };
    });
    return { mergeBase, headSha, commitLog, files };
  }
  fileLog(path, mergeBase) {
    try {
      return this.props.git.run(["log", "--no-color", "-n", "5", "--format=%h %ad %s", "--date=short", mergeBase, "--", path]);
    } catch {
      return "";
    }
  }
};

// src/action-steps/services/context-gathering/context-files.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

// src/action-steps/schemas/context-files/context-file-schemas.ts
var PersonSchema = external_exports.object({ login: external_exports.string(), id: external_exports.number(), human: external_exports.boolean(), decides: external_exports.boolean(), basis: external_exports.string() }).nullable();
var ReplySchema = external_exports.object({ commentId: external_exports.number(), url: external_exports.string(), createdAt: external_exports.string(), author: PersonSchema, body: external_exports.string().nullable() }).transform((reply) => ({
  comment_id: reply.commentId,
  url: reply.url,
  created_at: reply.createdAt,
  author: reply.author,
  body: reply.body
}));
var CommitsSinceSchema = external_exports.union([external_exports.string(), external_exports.array(external_exports.object({ sha: external_exports.string(), message: external_exports.string() }))]);
var PriorRecordSchema = external_exports.object({
  id: external_exports.string(),
  status: external_exports.string(),
  record: external_exports.custom(),
  artifact: external_exports.custom(),
  thread: external_exports.object({ threadId: external_exports.string(), resolved: external_exports.boolean(), resolvedBy: external_exports.unknown() }).transform((thread) => ({ thread_id: thread.threadId, resolved: thread.resolved, resolved_by: thread.resolvedBy })).optional(),
  replies: external_exports.union([external_exports.string(), external_exports.array(ReplySchema)])
}).transform((entry) => ({
  id: entry.id,
  status: entry.status,
  record: entry.record,
  artifact: entry.artifact,
  thread: entry.thread,
  replies: entry.replies
}));
var PriorFindingsFileSchema = external_exports.object({
  lastReviewedSha: external_exports.string().optional(),
  commitsSince: CommitsSinceSchema,
  recoveryNotes: external_exports.array(external_exports.string()),
  records: external_exports.array(PriorRecordSchema)
}).transform((file) => ({
  last_reviewed_sha: file.lastReviewedSha ?? null,
  commits_since: file.commitsSince,
  recovery_notes: file.recoveryNotes,
  records: file.records
}));
var ConversationFileSchema = external_exports.object({
  issueComments: external_exports.array(ReplySchema),
  reviews: external_exports.array(
    external_exports.object({ reviewId: external_exports.number(), state: external_exports.string(), url: external_exports.string(), author: PersonSchema, body: external_exports.string().nullable() }).transform((review) => ({
      review_id: review.reviewId,
      state: review.state,
      url: review.url,
      author: review.author,
      body: review.body
    }))
  )
}).transform((file) => ({ issue_comments: file.issueComments, reviews: file.reviews }));
var PullRequestFileSchema = external_exports.object({
  repository: external_exports.string(),
  number: external_exports.number(),
  url: external_exports.string(),
  title: external_exports.string(),
  body: external_exports.string().nullable(),
  author: external_exports.object({ login: external_exports.string(), id: external_exports.number() }),
  head: external_exports.object({ ref: external_exports.string(), sha: external_exports.string() }),
  base: external_exports.object({ ref: external_exports.string(), sha: external_exports.string(), mergeBase: external_exports.string(), defaultBranch: external_exports.string() }),
  stacked: external_exports.boolean(),
  changedLines: external_exports.number(),
  files: external_exports.array(
    external_exports.object({
      filename: external_exports.string(),
      status: external_exports.string(),
      additions: external_exports.number(),
      deletions: external_exports.number(),
      previousFilename: external_exports.string().optional()
    })
  )
}).transform((file) => ({
  repository: file.repository,
  number: file.number,
  url: file.url,
  title: file.title,
  body: file.body,
  author: file.author,
  head: file.head,
  base: { ref: file.base.ref, sha: file.base.sha, merge_base: file.base.mergeBase, default_branch: file.base.defaultBranch },
  stacked: file.stacked,
  changed_lines: file.changedLines,
  files: file.files.map(({ filename, status, additions, deletions, previousFilename }) => ({
    filename,
    status,
    additions,
    deletions,
    ...previousFilename ? { previous_filename: previousFilename } : {}
  }))
}));
var TierAFileSchema = external_exports.array(
  external_exports.object({ charter: external_exports.string(), language: external_exports.string().nullable(), appliesTo: external_exports.array(external_exports.string()), tierA: external_exports.array(external_exports.string()) })
);

// src/action-steps/services/context-gathering/context-files.ts
var ReviewerContextFilesPropsSchema = external_exports.object({
  directory: external_exports.string().describe("The directory the reviewer is given read access to.")
});
var ReviewerContextFiles = class {
  props;
  constructor(props) {
    this.props = ReviewerContextFilesPropsSchema.parse(props);
  }
  writeDiff(patch) {
    this.write("diff.patch", `${patch}
`);
  }
  writeHistory(input) {
    const lines = [
      `# Commits in this PR (${input.mergeBase.slice(0, 12)}..${input.headSha.slice(0, 12)})`,
      input.commitLog,
      "",
      "# Recent history of each changed file before this PR",
      ...input.files.map((file) => `## ${file.path}
${file.log || "(no history)"}`)
    ];
    this.write("history.txt", `${lines.join("\n")}
`);
  }
  writeReviewMaterials(policy) {
    this.write("method.md", policy.method);
    this.write("contract.md", policy.contract);
    this.write("charters.md", policy.charter);
    const charters = policy.charters.map((charter) => ({
      charter: charter.id,
      language: charter.language,
      appliesTo: charter.appliesTo,
      tierA: charter.tierA
    }));
    this.writeJson("tier-a.json", TierAFileSchema.parse(charters));
  }
  writeRepositoryRules(input) {
    const { rules } = input;
    const lines = [
      `# Repository rules at trusted commit ${input.trustedRef} (${input.defaultBranch})`,
      "",
      rules.missing.length > 0 ? `Missing: ${rules.missing.join(", ")}` : "Missing: none",
      ...rules.sources.map((source) => `
## ${source.path}

${source.contents}`)
    ];
    this.write("repo-rules.md", lines.join("\n"));
  }
  writePriorFindings(input) {
    this.writeJson("prior-findings.json", PriorFindingsFileSchema.parse(input));
  }
  writeConversation(input) {
    this.writeJson("conversation.json", ConversationFileSchema.parse(input));
  }
  writePullRequest(input) {
    this.writeJson("pull-request.json", PullRequestFileSchema.parse(input));
  }
  writeChecks(content) {
    this.writeJson("checks.json", content);
  }
  writeAuthority(input) {
    const commenters = input.commenters.map((entry) => `- @${entry.login} (id ${entry.id}): ${entry.human ? "human" : "bot"}, ${entry.decides ? "can decide" : "cannot decide"} (${entry.basis})`).join("\n");
    this.write("authority.md", `${input.policyDescription}

Commenters:
${commenters}
`);
  }
  write(name, contents) {
    writeFileSync(join(this.props.directory, name), contents);
  }
  writeJson(name, value) {
    this.write(name, JSON.stringify(value, null, 2));
  }
};

// src/action-steps/services/context-gathering/gather-errors.ts
var ManualReviewRefusedErrorPropsSchema = external_exports.object({ login: external_exports.string(), permission: external_exports.string() });
var ManualReviewRefusedError = class extends Error {
  constructor(props) {
    const { login, permission } = ManualReviewRefusedErrorPropsSchema.parse(props);
    super(`@${login} lacks write access (${permission}); refusing a manual review`);
    this.name = "ManualReviewRefusedError";
  }
};
var WorkspaceHeadMismatchErrorPropsSchema = external_exports.object({ headSha: external_exports.string() });
var WorkspaceHeadMismatchError = class extends Error {
  constructor(props) {
    const { headSha } = WorkspaceHeadMismatchErrorPropsSchema.parse(props);
    super(`workspace is not checked out at the PR head ${headSha}`);
    this.name = "WorkspaceHeadMismatchError";
  }
};
var MissingCommitErrorPropsSchema = external_exports.object({ sha: external_exports.string() });
var MissingCommitError = class extends Error {
  constructor(props) {
    const { sha } = MissingCommitErrorPropsSchema.parse(props);
    super(`commit ${sha} is missing from the checkout; check out with fetch-depth: 0`);
    this.name = "MissingCommitError";
  }
};

// src/action-steps/services/prompt-rendering/reviewer-prompt.ts
import { readFileSync } from "node:fs";
import { join as join2 } from "node:path";
var ReviewerPromptRequestSchema = external_exports.object({
  kitHome: external_exports.string().describe("The directory holding `prompts/`."),
  prNumber: external_exports.number(),
  repository: external_exports.string().describe("The repository as owner/name."),
  contextDir: external_exports.string().describe("The directory the reviewer reads."),
  trustedRef: external_exports.string(),
  headSha: external_exports.string(),
  requireFileCoverage: external_exports.boolean().describe("Whether the reviewer must account for every changed file in `coverage.files`."),
  lens: ReviewLensSchema.optional().describe("Renders a lens pass, `prompts/lens.md` with that lens's addendum, instead of the primary pass's `prompts/reviewer.md`.")
});
var TemplateReviewerPrompt = class _TemplateReviewerPrompt {
  static optionalFileCoverage = "**File coverage is optional here.** You may include `extensions.flight_rules.coverage.files` as `method.md` describes, but this action does not yet check it against the changed files. Where `method.md` says a changed file missing from `coverage.files` is reported as incomplete coverage, that does not apply in this action: leaving a file out does not make the pass INCOMPLETE.";
  static requiredFileCoverage = "**File coverage is required.** `extensions.flight_rules.coverage.files` must hold exactly one entry for every changed file in `pull-request.json`, as `method.md` describes: the new path for a renamed file, none for a deleted one. A changed file missing from `coverage.files`, or listed twice, makes the pass INCOMPLETE. Mark a file `reviewed` only after you read its diff.";
  render(request) {
    const { kitHome, prNumber, repository, contextDir, trustedRef, headSha, requireFileCoverage, lens } = ReviewerPromptRequestSchema.parse(request);
    return this.template(kitHome, lens).replaceAll("{{PR_NUMBER}}", String(prNumber)).replaceAll("{{REPOSITORY}}", repository).replaceAll("{{CONTEXT_DIR}}", contextDir).replaceAll("{{TRUSTED_REF}}", trustedRef).replaceAll("{{HEAD_SHA}}", headSha).replaceAll("{{FILE_COVERAGE}}", requireFileCoverage ? _TemplateReviewerPrompt.requiredFileCoverage : _TemplateReviewerPrompt.optionalFileCoverage);
  }
  promptFiles(kitHome) {
    return {
      reviewer: join2(kitHome, "prompts", "reviewer.md"),
      lensTemplate: join2(kitHome, "prompts", "lens.md"),
      lensFocus: (lens) => join2(kitHome, "prompts", "lenses", `${lens}.md`)
    };
  }
  template(kitHome, lens) {
    const files = this.promptFiles(kitHome);
    if (lens === void 0) return readFileSync(files.reviewer, "utf8");
    const focus = readFileSync(files.lensFocus(lens), "utf8").trim();
    return readFileSync(files.lensTemplate, "utf8").replaceAll("{{LENS_NAME}}", lens).replaceAll("{{LENS_FOCUS}}", focus);
  }
};
var reviewerPrompt = new TemplateReviewerPrompt();

// src/action-steps/services/pass-planning/review-pass-planner.ts
import { mkdirSync, writeFileSync as writeFileSync2 } from "node:fs";
import { join as join3 } from "node:path";

// src/action-steps/schemas/pass-settings/pass-settings-schema.ts
var PassSettingsSchema = external_exports.object({
  model: external_exports.string().min(1).describe("The primary pass's model."),
  maxTurns: external_exports.number().int().positive().describe("The primary pass's turn budget."),
  lenses: external_exports.array(ReviewLensSchema).describe("The lens passes that follow the primary pass, in slot order. None means a single pass."),
  lensModel: external_exports.string().min(1).optional().describe("The model of every lens pass; the primary model when unset."),
  lensMaxTurns: external_exports.number().int().positive().optional().describe("The turn budget of every lens pass; the primary turn budget when unset.")
});

// src/action-steps/services/pass-planning/review-pass-planner.ts
var ReviewPassPlanRequestSchema = external_exports.object({
  settings: PassSettingsSchema,
  kitHome: external_exports.string().describe("The directory holding `prompts/`."),
  outDir: external_exports.string().describe("Where `prompts/<id>.md` for every pass and `pass-plan.json` are written."),
  prNumber: external_exports.number(),
  repository: external_exports.string().describe("The repository as owner/name."),
  contextDir: external_exports.string().describe("The directory every pass reads."),
  trustedRef: external_exports.string(),
  headSha: external_exports.string(),
  requireFileCoverage: external_exports.boolean().describe("Whether every pass must account for every changed file in `coverage.files`.")
});
var FileReviewPassPlanner = class {
  plan(request) {
    const { settings, outDir, ...promptRequest } = ReviewPassPlanRequestSchema.parse(request);
    const promptsDir = join3(outDir, "prompts");
    mkdirSync(promptsDir, { recursive: true });
    const lensSlots = settings.lenses.map((lens, index) => ({ id: `lens-${index + 1}`, lens }));
    const passes = [
      this.pass({ id: "primary", model: settings.model, maxTurns: settings.maxTurns, promptsDir, prompt: reviewerPrompt.render(promptRequest) }),
      ...lensSlots.map(
        ({ id, lens }) => this.pass({
          id,
          lens,
          model: settings.lensModel ?? settings.model,
          maxTurns: settings.lensMaxTurns ?? settings.maxTurns,
          promptsDir,
          prompt: reviewerPrompt.render({ ...promptRequest, lens })
        })
      )
    ];
    const plan = PassPlanSchema.parse(passes);
    writeFileSync2(join3(outDir, "pass-plan.json"), `${JSON.stringify(plan, null, 2)}
`);
    return plan;
  }
  pass(input) {
    const promptFile = join3(input.promptsDir, `${input.id}.md`);
    writeFileSync2(promptFile, input.prompt);
    return {
      id: input.id,
      role: input.lens === void 0 ? "primary" : "lens",
      ...input.lens === void 0 ? {} : { lens: input.lens },
      promptFile,
      model: input.model,
      maxTurns: input.maxTurns
    };
  }
};
var reviewPassPlanner = new FileReviewPassPlanner();

// src/ci/services/checks-file/checks-file.ts
var ChecksFileSchema = external_exports.object({
  headSha: external_exports.string(),
  fetchedAt: external_exports.string(),
  available: external_exports.boolean(),
  note: external_exports.string(),
  pending: external_exports.number(),
  checkRuns: external_exports.array(
    external_exports.object({
      checkRunId: external_exports.number(),
      name: external_exports.string(),
      app: external_exports.string().nullable(),
      status: external_exports.string(),
      conclusion: external_exports.string().nullable(),
      url: external_exports.string().nullable(),
      completedAt: external_exports.string().nullable()
    })
  ),
  commitStatus: external_exports.object({
    state: external_exports.string(),
    statuses: external_exports.array(external_exports.object({ context: external_exports.string(), state: external_exports.string(), description: external_exports.string().nullable(), url: external_exports.string().nullable() }))
  })
}).transform((file) => ({
  head_sha: file.headSha,
  fetched_at: file.fetchedAt,
  available: file.available,
  note: file.note,
  pending: file.pending,
  check_runs: file.checkRuns.map((run) => ({
    check_run_id: run.checkRunId,
    name: run.name,
    app: run.app,
    status: run.status,
    conclusion: run.conclusion,
    url: run.url,
    completed_at: run.completedAt
  })),
  commit_status: file.commitStatus
}));
var ReviewerChecksFile = class {
  build(checks, sha, fetchedAt) {
    return checks instanceof Error ? this.unavailable(checks, sha, fetchedAt) : this.available(checks, sha, fetchedAt);
  }
  notCollected(reason, sha, fetchedAt) {
    return this.unverified(`CI results were not collected: ${reason}.`, sha, fetchedAt);
  }
  unavailable(error, sha, fetchedAt) {
    return this.unverified(`CI state could not be fetched (${error.message}).`, sha, fetchedAt);
  }
  unverified(cause, sha, fetchedAt) {
    return ChecksFileSchema.parse({
      headSha: sha,
      fetchedAt,
      available: false,
      note: `${cause} Treat every CI outcome as unverified.`,
      pending: 0,
      checkRuns: [],
      commitStatus: { state: "unknown", statuses: [] }
    });
  }
  available(checks, sha, fetchedAt) {
    return ChecksFileSchema.parse({
      headSha: sha,
      fetchedAt,
      available: true,
      note: "Snapshot taken before the review started; CI often runs alongside this review, so pending entries are normal. Only a check run with status completed and conclusion success can be cited, as check_run evidence with its check_run_id. This review's own jobs are excluded.",
      pending: checks.runs.filter((run) => run.status !== "completed").length + checks.status.statuses.filter((status) => status.state === "pending").length,
      checkRuns: checks.runs.map((run) => ({
        checkRunId: run.id,
        name: run.name,
        app: run.app,
        status: run.status,
        conclusion: run.conclusion,
        url: run.htmlUrl ?? run.detailsUrl,
        completedAt: run.completedAt
      })),
      commitStatus: {
        state: checks.status.totalCount > 0 ? checks.status.state : "none",
        statuses: checks.status.statuses.map((status) => ({
          context: status.context,
          state: status.state,
          description: status.description,
          url: status.targetUrl
        }))
      }
    });
  }
};
var checksFile = new ReviewerChecksFile();

// src/pull-request/services/head-paths/head-paths.ts
var StatusHeadPaths = class {
  of(files) {
    return files.filter((file) => file.status !== "removed").map((file) => file.filename);
  }
};
var headPaths = new StatusHeadPaths();

// src/pull-request/services/workspace-git/workspace-git.ts
import { execFileSync } from "node:child_process";
var LocalWorkspaceGitPropsSchema = external_exports.object({
  cwd: external_exports.string().describe("The checked-out repository.")
});
var LocalWorkspaceGit = class {
  props;
  constructor(props) {
    this.props = LocalWorkspaceGitPropsSchema.parse(props);
  }
  run(args) {
    return execFileSync("git", args, { cwd: this.props.cwd, encoding: "utf8", maxBuffer: 2e8 }).trim();
  }
  hasCommit(sha) {
    try {
      this.run(["cat-file", "-e", `${sha}^{commit}`]);
      return true;
    } catch {
      return false;
    }
  }
};

export {
  GitChangeHistory,
  ReviewerContextFiles,
  ManualReviewRefusedError,
  WorkspaceHeadMismatchError,
  MissingCommitError,
  PassSettingsSchema,
  reviewerPrompt,
  reviewPassPlanner,
  checksFile,
  headPaths,
  LocalWorkspaceGit
};
