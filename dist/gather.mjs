import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);
import {
  FOLLOW_UP_MARKER,
  FetchGitHubClient,
  FileReviewPolicy,
  GitHubHeadChecksSource,
  GitHubPullSnapshotSource,
  GitHubStepOutput,
  JsonGatherStateFile,
  JsonReviewCodec,
  ProcessActionEnvironment,
  SUMMARY_MARKER,
  decisionAuthority,
  external_exports,
  strictMode
} from "./chunks/chunk-W3FZEZ5W.mjs";

// src/action-steps/services/context-gathering/review-context-gatherer.ts
import { mkdirSync } from "node:fs";
import { join as join3 } from "node:path";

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

// src/pull-request/services/account-classifier/account-classifier.ts
var GitHubAccountClassifier = class {
  isHuman(user) {
    return user !== null && user.type === "User";
  }
};
var accountClassifier = new GitHubAccountClassifier();

// src/action-steps/services/context-gathering/commenter-directory.ts
var AuthorityCommenterDirectoryPropsSchema = external_exports.object({
  authority: external_exports.array(external_exports.custom((value) => typeof value === "object" && value !== null))
});
var AuthorityCommenterDirectory = class {
  byId;
  constructor(props) {
    const { authority } = AuthorityCommenterDirectoryPropsSchema.parse(props);
    this.byId = new Map(authority.map((entry) => [entry.id, entry]));
  }
  person(user) {
    if (user === null) return null;
    return this.byId.get(user.id) ?? { login: user.login, id: user.id, human: accountClassifier.isHuman(user), decides: false, basis: "unknown" };
  }
};

// src/action-steps/services/context-gathering/commits-since.ts
var GitHubCommitsSincePropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name.")
});
var GitHubCommitsSince = class {
  props;
  constructor(props) {
    this.props = GitHubCommitsSincePropsSchema.parse(props);
  }
  async describe(lastReviewedSha, headSha) {
    if (lastReviewedSha === void 0) return "first review of this PR";
    if (lastReviewedSha === headSha) return "no new commits since the last reviewed head";
    try {
      const compare = await this.props.client.get(`/repos/${this.props.repo}/compare/${lastReviewedSha}...${headSha}`);
      if (compare.status !== "ahead") return `history was rewritten since ${lastReviewedSha} (compare status ${compare.status})`;
      return compare.commits.map((commit) => ({ sha: commit.sha, message: commit.commit.message.split("\n")[0] ?? "" }));
    } catch {
      return `history was rewritten since ${lastReviewedSha}; that commit is no longer reachable`;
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

// src/action-steps/services/context-gathering/prior-findings.ts
var ThreadedPriorFindings = class {
  build(request) {
    const { snapshot, recovered, directory } = request;
    const records = recovered.records.map((entry) => {
      const location = entry.location;
      const rootCommentId = location.kind === "review_comment" ? location.comment_id : void 0;
      const thread = snapshot.threads.find((candidate) => rootCommentId !== void 0 && candidate.rootCommentId === rootCommentId);
      const replies = rootCommentId === void 0 ? "body finding: replies are in conversation.json" : snapshot.reviewComments.filter((comment) => comment.in_reply_to_id === rootCommentId).map((comment) => ({
        commentId: comment.id,
        url: comment.html_url,
        createdAt: comment.created_at,
        author: directory.person(comment.user),
        body: comment.body
      }));
      return {
        id: entry.record.finding.id,
        status: entry.record.status,
        record: entry.record,
        artifact: { ...location, url: entry.url },
        thread: thread && { threadId: thread.id, resolved: thread.isResolved, resolvedBy: thread.resolvedBy },
        replies
      };
    });
    return {
      lastReviewedSha: recovered.state?.sha,
      commitsSince: request.commitsSince,
      recoveryNotes: recovered.notes,
      records
    };
  }
};

// src/action-steps/services/context-gathering/skip-reasons.ts
var PullSkipReasons = class {
  reasonFor(input) {
    const pull = input.snapshot.pull;
    const { skipLabel, expectedHeadSha } = input;
    if (pull.state !== "open") return `PR #${pull.number} is not open`;
    if (pull.draft) return `PR #${pull.number} is a draft`;
    if (pull.head.repo?.full_name !== input.repo) return `PR #${pull.number} comes from a fork`;
    if (skipLabel !== "" && pull.labels.some((label) => label.name === skipLabel))
      return `PR #${pull.number} has the \`${skipLabel}\` label`;
    if (expectedHeadSha !== "" && expectedHeadSha !== pull.head.sha)
      return `stale event: it ran for ${expectedHeadSha.slice(0, 7)} but the PR head is ${pull.head.sha.slice(0, 7)}`;
    return "";
  }
};
var skipReasons = new PullSkipReasons();

// src/action-steps/services/context-gathering/workspace-git.ts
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

// src/action-steps/services/json-quoting/json-quoter.ts
var ShellJsonQuoter = class {
  quote(value) {
    return JSON.stringify(value).replaceAll("'", "\\u0027");
  }
};
var jsonQuoter = new ShellJsonQuoter();

// src/action-steps/services/prompt-rendering/reviewer-prompt.ts
import { readFileSync } from "node:fs";
import { join as join2 } from "node:path";
var ReviewerPromptRequestSchema = external_exports.object({
  kitHome: external_exports.string().describe("The directory holding `prompts/reviewer.md`."),
  prNumber: external_exports.number(),
  repository: external_exports.string().describe("The repository as owner/name."),
  contextDir: external_exports.string().describe("The directory the reviewer reads."),
  trustedRef: external_exports.string(),
  headSha: external_exports.string()
});
var TemplateReviewerPrompt = class {
  render(request) {
    const { kitHome, prNumber, repository, contextDir, trustedRef, headSha } = ReviewerPromptRequestSchema.parse(request);
    return readFileSync(join2(kitHome, "prompts", "reviewer.md"), "utf8").replaceAll("{{PR_NUMBER}}", String(prNumber)).replaceAll("{{REPOSITORY}}", repository).replaceAll("{{CONTEXT_DIR}}", contextDir).replaceAll("{{TRUSTED_REF}}", trustedRef).replaceAll("{{HEAD_SHA}}", headSha);
  }
};
var reviewerPrompt = new TemplateReviewerPrompt();

// src/authority/services/commenter-authority-resolver/commenter-authority-resolver.ts
var GitHubCommenterAuthorityResolverPropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name."),
  policy: external_exports.custom((value) => typeof value === "object" && value !== null)
});
var GitHubCommenterAuthorityResolver = class _GitHubCommenterAuthorityResolver {
  static writerPermissions = ["admin", "maintain", "write"];
  props;
  constructor(props) {
    this.props = GitHubCommenterAuthorityResolverPropsSchema.parse(props);
  }
  async resolve(prAuthorId, users) {
    const mapped = new Set(Object.values(this.props.policy.owners).flat().map((login) => login.toLowerCase()));
    const unique = [...new Map(users.map((user) => [user.id, user])).values()];
    return Promise.all(unique.map((user) => this.resolveOne(user, prAuthorId, mapped)));
  }
  async resolveOne(user, prAuthorId, mapped) {
    const human = accountClassifier.isHuman(user);
    const base = { login: user.login, id: user.id, human };
    if (!human) return { ...base, decides: false, basis: "bot or app account" };
    if (mapped.has(user.login.toLowerCase()))
      return { ...base, decides: true, basis: "explicit decision-owner mapping (only for the roles it maps)" };
    if (this.props.policy.requireMapping) return { ...base, decides: false, basis: "not in the required owner mapping" };
    if (user.id === prAuthorId) return { ...base, decides: false, basis: "PR author" };
    try {
      const { permission } = await this.props.client.get(
        `/repos/${this.props.repo}/collaborators/${encodeURIComponent(user.login)}/permission`
      );
      const writer = _GitHubCommenterAuthorityResolver.writerPermissions.includes(permission);
      return {
        ...base,
        decides: writer,
        basis: writer ? `independent repository ${permission} access (fallback)` : `repository ${permission} access`
      };
    } catch {
      return { ...base, decides: false, basis: "repository permission could not be read" };
    }
  }
};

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
  unavailable(error, sha, fetchedAt) {
    return ChecksFileSchema.parse({
      headSha: sha,
      fetchedAt,
      available: false,
      note: `CI state could not be fetched (${error.message}). Treat every CI outcome as unverified.`,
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

// src/config/services/decision-owners/decision-owner-parser.ts
var INPUT_NAME = "decision-owners";
var OwnerMapSchema = external_exports.record(external_exports.string().min(1), external_exports.array(external_exports.string().min(1)).min(1));
var JsonOwnerMapSchema = external_exports.string().startsWith("{").transform((text, ctx) => {
  try {
    return JSON.parse(text);
  } catch (error) {
    ctx.addIssue({
      code: "custom",
      message: `The ${INPUT_NAME} input is not valid JSON: ${error instanceof Error ? error.message : String(error)}`
    });
    return external_exports.NEVER;
  }
}).pipe(OwnerMapSchema);
var LoginListSchema = external_exports.string().refine((text) => !text.startsWith("{")).transform(
  (text) => text.split(/[\s,]+/).map((login) => login.replace(/^@/, "").trim()).filter((login) => login !== "")
).transform((logins) => logins.length === 0 ? {} : { "*": logins });
var DecisionOwnersInputSchema = external_exports.object({
  [INPUT_NAME]: external_exports.string().trim().pipe(external_exports.union([JsonOwnerMapSchema, LoginListSchema]))
});
var TextDecisionOwnerParser = class {
  parse(raw) {
    return DecisionOwnersInputSchema.parse({ [INPUT_NAME]: raw })[INPUT_NAME];
  }
};
var decisionOwnerParser = new TextDecisionOwnerParser();

// src/pull-request/services/reviewed-changes/reviewed-changes.ts
import { execFileSync as execFileSync2 } from "node:child_process";
var GitReviewedChangesPropsSchema = external_exports.strictObject({
  cwd: external_exports.string().min(1).describe("The checkout holding the reviewed and current heads.")
});
var ShaSchema = external_exports.string().regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/);
var GitReviewedChanges = class _GitReviewedChanges {
  static maxGitOutputBytes = 2e8;
  props;
  constructor(props) {
    this.props = GitReviewedChangesPropsSchema.parse(props);
  }
  diff(last, head) {
    const lastSha = ShaSchema.safeParse(last);
    const headSha = ShaSchema.safeParse(head);
    if (!lastSha.success || !headSha.success) return null;
    if (!this.succeeds(["cat-file", "-e", `${lastSha.data}^{commit}`])) return null;
    if (!this.succeeds(["merge-base", "--is-ancestor", lastSha.data, headSha.data])) return null;
    let text;
    try {
      text = this.run(["diff", "--src-prefix=a/", "--dst-prefix=b/", "--no-color", "--no-ext-diff", "-U0", "--find-renames", lastSha.data, headSha.data]);
    } catch {
      return null;
    }
    return text === "" || text.endsWith("\n") ? text : `${text}
`;
  }
  run(args) {
    return execFileSync2("git", args, { cwd: this.props.cwd, encoding: "utf8", maxBuffer: _GitReviewedChanges.maxGitOutputBytes, stdio: ["ignore", "pipe", "pipe"] });
  }
  succeeds(args) {
    try {
      this.run(args);
      return true;
    } catch {
      return false;
    }
  }
};

// src/review/state/services/recovery/state-recovery.ts
var MarkerStateRecovery = class {
  codec = new JsonReviewCodec();
  recover(snapshot, trustedIds) {
    const problems = [];
    const notes = [];
    const summaries = snapshot.issueComments.filter(
      (comment) => this.isTrusted(comment.user?.id, trustedIds) && (comment.body ?? "").includes(SUMMARY_MARKER)
    );
    const readable = [];
    let stateUnreadable = false;
    for (const comment of summaries) {
      const outcome = this.readSummary(comment, trustedIds);
      if ("problem" in outcome) {
        stateUnreadable = true;
        problems.push(outcome.problem);
      } else {
        readable.push(outcome);
      }
    }
    if (readable.length > 1) notes.push(`found ${readable.length} readable summary comments; using the most recently updated`);
    const summary = readable.sort((a, b) => b.updated.localeCompare(a.updated))[0];
    const state = summary?.state;
    const findings = this.readAllFindings(snapshot, trustedIds);
    problems.push(...findings.problems);
    const byId = /* @__PURE__ */ new Map();
    for (const entry of findings.found) byId.set(entry.record.finding.id, [...byId.get(entry.record.finding.id) ?? [], entry]);
    const records = [];
    const unrecovered = [];
    const indexed = /* @__PURE__ */ new Set();
    for (const entry of state?.records ?? []) {
      if (entry.status === "informational") continue;
      indexed.add(entry.id);
      const copies = byId.get(entry.id) ?? [];
      const located = copies.find((candidate) => this.sameLocation(candidate.location, entry.location));
      if (located === void 0) {
        problems.push(`finding ${entry.id} (${entry.status}) is indexed but its marker is missing`);
        unrecovered.push(entry);
        continue;
      }
      if (copies.length > 1)
        notes.push(`finding ${entry.id} has ${copies.length - 1} duplicate marker${copies.length === 2 ? "" : "s"} besides its indexed one`);
      if (located.record.status !== entry.status)
        notes.push(`finding ${entry.id} is ${located.record.status} in its marker but ${entry.status} in the index`);
      records.push(located);
    }
    for (const [id, entries] of byId) {
      if (indexed.has(id)) continue;
      if (entries.length > 1) problems.push(`orphan finding ${id} appears in ${entries.length} places`);
      notes.push(`recovered unindexed finding ${id} from a partial post`);
      records.push(entries[0]);
    }
    const informational = (state?.records ?? []).filter(
      (entry) => entry.status === "informational"
    );
    return { summaryCommentId: summary?.id ?? null, state, records, informational, unrecovered, stateUnreadable, problems, notes };
  }
  /**
   * Every trusted summary is parsed: an unreadable one may hold the only index of earlier records, so it
   * keeps every pass INCOMPLETE (and is never overwritten) until a human repairs or deletes it.
   */
  readSummary(comment, trustedIds) {
    const unreadable = (reason) => ({
      problem: `summary comment ${comment.html_url} has unreadable state (${reason}); repair or delete it`
    });
    let parsed;
    try {
      parsed = this.codec.readState({ body: comment.body ?? "", authorId: comment.user.id, trustedAuthorIds: trustedIds });
    } catch (error) {
      return unreadable(error.message);
    }
    if (parsed === void 0) return unreadable("it has no state marker");
    return { id: comment.id, updated: comment.updated_at, state: parsed };
  }
  readAllFindings(snapshot, trustedIds) {
    const findings = { found: [], problems: [] };
    for (const comment of snapshot.reviewComments) {
      if (this.isTrusted(comment.user?.id, trustedIds) && comment.in_reply_to_id === void 0)
        this.readFindings(findings, comment.body ?? "", comment.user.id, { kind: "review_comment", comment_id: comment.id }, comment.html_url, trustedIds);
    }
    for (const review of snapshot.reviews) {
      if (this.isTrusted(review.user?.id, trustedIds) && review.body)
        this.readFindings(findings, review.body, review.user.id, { kind: "review_body", review_id: review.id }, review.html_url, trustedIds);
    }
    return findings;
  }
  readFindings(findings, body, authorId, location, url, trustedIds) {
    try {
      for (const record of this.codec.readFindings({ body, authorId, trustedAuthorIds: trustedIds }))
        findings.found.push({ record, location, url });
    } catch (error) {
      findings.problems.push(`unreadable finding marker at ${url}: ${error.message}`);
    }
  }
  isTrusted(id, trustedIds) {
    return id !== void 0 && trustedIds.includes(id);
  }
  sameLocation(a, b) {
    return a.kind === "review_comment" && b.kind === "review_comment" ? a.comment_id === b.comment_id : a.kind === "review_body" && b.kind === "review_body" && a.review_id === b.review_id;
  }
};
var stateRecovery = new MarkerStateRecovery();

// src/action-steps/services/context-gathering/review-context-gatherer.ts
var ActionReviewContextGathererPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null)
});
var ActionReviewContextGatherer = class {
  props;
  constructor(props) {
    this.props = ActionReviewContextGathererPropsSchema.parse(props);
  }
  async run() {
    try {
      await this.gather(this.props.environment.gatherInput());
      return 0;
    } catch (error) {
      console.error(`::error::${error.message}`);
      return 1;
    }
  }
  async gather(input) {
    const repo = input.GITHUB_REPOSITORY;
    const client = new FetchGitHubClient({ token: input.GH_TOKEN, apiUrl: input.GITHUB_API_URL, graphqlUrl: input.GITHUB_GRAPHQL_URL });
    const contextDir = join3(input.OUT_DIR, "context");
    mkdirSync(contextDir, { recursive: true });
    await this.requireWriteAccessForManualReview(client, input);
    const bot = await client.get(`/users/${encodeURIComponent(`${input.APP_SLUG}[bot]`)}`);
    const snapshot = await new GitHubPullSnapshotSource({ client, repo }).snapshot(input.PR_NUMBER);
    const run = {
      input,
      client,
      snapshot,
      bot,
      contextDir,
      state: this.initialState(input, snapshot, bot),
      reviewedChanges: new GitReviewedChanges({ cwd: input.WORKSPACE }),
      files: new ReviewerContextFiles({ directory: contextDir }),
      output: new GitHubStepOutput({ file: input.GITHUB_OUTPUT }),
      stateFile: new JsonGatherStateFile({ directory: input.OUT_DIR })
    };
    if (run.state.skipReason !== "") {
      console.log(`Skipping review: ${run.state.skipReason}`);
      return this.finish(run);
    }
    run.state.changesSinceReview = this.changesSinceReview(run);
    run.state.incompleteReason = this.incompleteReason(snapshot, input.MAX_CHANGED_LINES);
    if (run.state.incompleteReason !== "") return this.finish(run);
    await this.writeContext(run);
    this.publishPrompt(run);
    this.finish(run);
  }
  async requireWriteAccessForManualReview(client, input) {
    if (input.EVENT_NAME !== "issue_comment") return;
    const { permission } = await client.get(
      `/repos/${input.GITHUB_REPOSITORY}/collaborators/${encodeURIComponent(input.SENDER_LOGIN)}/permission`
    );
    if (!["admin", "maintain", "write"].includes(permission)) throw new ManualReviewRefusedError({ login: input.SENDER_LOGIN, permission });
  }
  initialState(input, snapshot, bot) {
    const pull = snapshot.pull;
    const policy = {
      owners: decisionOwnerParser.parse(input.DECISION_OWNERS),
      requireMapping: input.REQUIRE_DECISION_MAPPING
    };
    const recovered = stateRecovery.recover(snapshot, [bot.id]);
    const summary = snapshot.issueComments.find((comment) => comment.id === recovered.summaryCommentId);
    return {
      prNumber: pull.number,
      headSha: pull.head.sha,
      botId: bot.id,
      run: false,
      skipReason: skipReasons.reasonFor({
        snapshot,
        repo: input.GITHUB_REPOSITORY,
        skipLabel: input.SKIP_LABEL,
        expectedHeadSha: input.EXPECTED_HEAD_SHA
      }),
      incompleteReason: "",
      trustedRef: "",
      charters: [],
      tierA: [],
      policy,
      recovered,
      summaryUrl: summary?.html_url ?? pull.html_url,
      changesSinceReview: null
    };
  }
  /** A head recorded by an INCOMPLETE pass is never trusted: the reviewer may not have run, so no code is known to have been seen. */
  changesSinceReview(run) {
    const last = run.state.recovered.state;
    if (last === void 0 || last.outcome === "INCOMPLETE") return null;
    return run.reviewedChanges.diff(last.sha, run.snapshot.pull.head.sha);
  }
  incompleteReason(snapshot, maxChangedLines) {
    const pull = snapshot.pull;
    const changedLines = pull.additions + pull.deletions;
    if (snapshot.files.length !== pull.changed_files)
      return `GitHub listed ${snapshot.files.length} of the PR's ${pull.changed_files} changed files (the file list caps at 3000); split the PR`;
    if (changedLines > maxChangedLines)
      return `the PR changes ${changedLines} lines, above the ${maxChangedLines}-line review limit; split it into smaller PRs`;
    return "";
  }
  async writeContext(run) {
    const { input, client, snapshot, bot, state, files } = run;
    const pull = snapshot.pull;
    const repo = input.GITHUB_REPOSITORY;
    const headSha = pull.head.sha;
    const defaultBranch = pull.base.repo.default_branch;
    const git = new LocalWorkspaceGit({ cwd: input.WORKSPACE });
    state.trustedRef = await this.verifyCheckout(git, client, run);
    const mergeBase = git.run(["merge-base", pull.base.sha, headSha]);
    files.writeDiff(git.run(["diff", "--no-color", "--find-renames", mergeBase, headSha]));
    files.writeHistory(new GitChangeHistory({ git }).collect({ mergeBase, headSha, files: snapshot.files }));
    this.writeReviewPolicy(run, defaultBranch);
    const users = [
      ...snapshot.issueComments.map((comment) => comment.user),
      ...snapshot.reviewComments.map((comment) => comment.user),
      ...snapshot.reviews.map((review) => review.user)
    ].filter((user) => user !== null);
    const authority = await new GitHubCommenterAuthorityResolver({ client, repo, policy: state.policy }).resolve(pull.user.id, users);
    const directory = new AuthorityCommenterDirectory({ authority });
    const commitsSince = await new GitHubCommitsSince({ client, repo }).describe(state.recovered.state?.sha, headSha);
    files.writePriorFindings(new ThreadedPriorFindings().build({ snapshot, recovered: state.recovered, directory, commitsSince }));
    files.writeConversation({
      issueComments: snapshot.issueComments.filter((comment) => comment.id !== state.recovered.summaryCommentId && !this.isFollowUpComment(comment, bot.id)).map((comment) => ({
        commentId: comment.id,
        url: comment.html_url,
        createdAt: comment.created_at,
        author: directory.person(comment.user),
        body: comment.body
      })),
      reviews: snapshot.reviews.filter((review) => review.user?.id !== bot.id && review.body).map((review) => ({ reviewId: review.id, state: review.state, url: review.html_url, author: directory.person(review.user), body: review.body }))
    });
    files.writePullRequest({
      repository: repo,
      number: pull.number,
      url: pull.html_url,
      title: pull.title,
      body: pull.body,
      author: { login: pull.user.login, id: pull.user.id },
      head: { ref: pull.head.ref, sha: headSha },
      base: { ref: pull.base.ref, sha: pull.base.sha, mergeBase, defaultBranch },
      stacked: pull.base.ref !== defaultBranch,
      changedLines: pull.additions + pull.deletions,
      files: snapshot.files.map((file) => ({
        filename: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        previousFilename: file.previous_filename
      }))
    });
    files.writeChecks(checksFile.build(await this.loadChecks(client, input, headSha), headSha, (/* @__PURE__ */ new Date()).toISOString()));
    files.writeAuthority({ policyDescription: decisionAuthority.describePolicy(state.policy, pull.user.login), commenters: authority });
  }
  isFollowUpComment(comment, botId) {
    return comment.user?.id === botId && (comment.body ?? "").trimStart().startsWith(FOLLOW_UP_MARKER);
  }
  async verifyCheckout(git, client, run) {
    const pull = run.snapshot.pull;
    const headSha = pull.head.sha;
    if (git.run(["rev-parse", "HEAD"]) !== headSha) throw new WorkspaceHeadMismatchError({ headSha });
    const trusted = await client.get(
      `/repos/${run.input.GITHUB_REPOSITORY}/branches/${encodeURIComponent(pull.base.repo.default_branch)}`
    );
    for (const sha of [trusted.commit.sha, pull.base.sha]) if (!git.hasCommit(sha)) throw new MissingCommitError({ sha });
    return trusted.commit.sha;
  }
  writeReviewPolicy(run, defaultBranch) {
    const { input, state, snapshot, files } = run;
    const policy = new FileReviewPolicy({ home: join3(input.KIT_HOME, "flight-rules") });
    const loaded = policy.load({ paths: snapshot.files.map((file) => file.filename) });
    state.charters = loaded.charters.map((charter) => charter.id);
    state.tierA = loaded.tierA;
    const rules = policy.repository({ cwd: input.WORKSPACE, trustedRef: state.trustedRef, contextPath: input.CONTEXT_PATH });
    files.writeReviewMaterials(loaded);
    files.writeRepositoryRules({ trustedRef: state.trustedRef, defaultBranch, rules });
  }
  /** A missing Checks permission or an API outage leaves CI unverified for the reviewer instead of stopping the review. */
  async loadChecks(client, input, headSha) {
    try {
      return await new GitHubHeadChecksSource({ client, repo: input.GITHUB_REPOSITORY, runId: input.GITHUB_RUN_ID }).load(headSha);
    } catch (error) {
      console.log(`::warning::could not read CI state for the reviewer: ${error.message}`);
      return error;
    }
  }
  publishPrompt(run) {
    const { input, state, snapshot } = run;
    const prompt = reviewerPrompt.render({
      kitHome: input.KIT_HOME,
      prNumber: snapshot.pull.number,
      repository: input.GITHUB_REPOSITORY,
      contextDir: run.contextDir,
      trustedRef: state.trustedRef,
      headSha: snapshot.pull.head.sha
    });
    state.run = true;
    run.output.set("prompt", prompt);
    run.output.set("schema", jsonQuoter.quote(strictMode.reviewerSchema(input.KIT_HOME)));
  }
  finish(run) {
    const { state, output } = run;
    run.stateFile.write(state);
    output.set("run", String(state.run));
    output.set("skip", String(state.skipReason !== ""));
    output.set("head_sha", state.headSha);
    output.set("context_dir", run.contextDir);
  }
};

// src/gather.ts
process.exit(await new ActionReviewContextGatherer({ environment: new ProcessActionEnvironment() }).run());
