import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);
import {
  FetchGitHubClient,
  FileReviewPolicy,
  GitHubHeadChecksSource,
  GitHubPullSnapshotSource,
  JsonReviewCodec,
  ProcessActionEnvironment,
  SUMMARY_MARKER,
  decisionAuthority,
  external_exports,
  strictMode
} from "./chunks/chunk-II2S7YJC.mjs";

// src/gather.ts
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// src/pull-request/services/user-kind/user-kind.ts
var GitHubUserKind = class {
  isHuman(user) {
    return user !== null && user.type === "User";
  }
};
var userKind = new GitHubUserKind();

// src/authority/services/commenters/commenter-authority-resolver.ts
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
    const human = userKind.isHuman(user);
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
var DecisionOwnersSchema = external_exports.record(external_exports.string().min(1), external_exports.array(external_exports.string().min(1)).min(1));
var TextDecisionOwnerParser = class {
  parse(raw) {
    const text = raw.trim();
    if (text === "") return {};
    if (text.startsWith("{")) return DecisionOwnersSchema.parse(JSON.parse(text));
    const logins = text.split(/[\s,]+/).map((login) => login.replace(/^@/, "").trim()).filter((login) => login !== "");
    return logins.length === 0 ? {} : { "*": logins };
  }
};
var decisionOwnerParser = new TextDecisionOwnerParser();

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

// src/gather.ts
function output(file, name, value) {
  const delimiter = `EOF_${Math.random().toString(36).slice(2)}`;
  appendFileSync(file, `${name}<<${delimiter}
${value}
${delimiter}
`);
}
function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 2e8 }).trim();
}
function hasCommit(cwd, sha) {
  try {
    git(cwd, ["cat-file", "-e", `${sha}^{commit}`]);
    return true;
  } catch {
    return false;
  }
}
function skipReason(snapshot, repo, skipLabel, expectedHead) {
  const pull = snapshot.pull;
  if (pull.state !== "open") return `PR #${pull.number} is not open`;
  if (pull.draft) return `PR #${pull.number} is a draft`;
  if (pull.head.repo?.full_name !== repo) return `PR #${pull.number} comes from a fork`;
  if (skipLabel !== "" && pull.labels.some((label) => label.name === skipLabel))
    return `PR #${pull.number} has the \`${skipLabel}\` label`;
  if (expectedHead !== "" && expectedHead !== pull.head.sha)
    return `stale event: it ran for ${expectedHead.slice(0, 7)} but the PR head is ${pull.head.sha.slice(0, 7)}`;
  return "";
}
async function main() {
  const input = new ProcessActionEnvironment().gatherInput();
  const repo = input.GITHUB_REPOSITORY;
  const client = new FetchGitHubClient({ token: input.GH_TOKEN, apiUrl: input.GITHUB_API_URL, graphqlUrl: input.GITHUB_GRAPHQL_URL });
  const contextDir = join(input.OUT_DIR, "context");
  mkdirSync(contextDir, { recursive: true });
  if (input.EVENT_NAME === "issue_comment") {
    const { permission } = await client.get(
      `/repos/${repo}/collaborators/${encodeURIComponent(input.SENDER_LOGIN)}/permission`
    );
    if (!["admin", "maintain", "write"].includes(permission))
      throw new Error(`@${input.SENDER_LOGIN} lacks write access (${permission}); refusing a manual review`);
  }
  const bot = await client.get(`/users/${encodeURIComponent(`${input.APP_SLUG}[bot]`)}`);
  const snapshot = await new GitHubPullSnapshotSource({ client, repo }).snapshot(input.PR_NUMBER);
  const pull = snapshot.pull;
  const headSha = pull.head.sha;
  const policy = {
    owners: decisionOwnerParser.parse(input.DECISION_OWNERS),
    requireMapping: input.REQUIRE_DECISION_MAPPING
  };
  const recovered = stateRecovery.recover(snapshot, [bot.id]);
  const summary = snapshot.issueComments.find((comment) => comment.id === recovered.summaryCommentId);
  const state = {
    prNumber: pull.number,
    headSha,
    botId: bot.id,
    run: false,
    skipReason: skipReason(snapshot, repo, input.SKIP_LABEL, input.EXPECTED_HEAD_SHA),
    incompleteReason: "",
    trustedRef: "",
    charters: [],
    tierA: [],
    policy,
    recovered,
    summaryUrl: summary?.html_url ?? pull.html_url
  };
  const finish = () => {
    writeFileSync(join(input.OUT_DIR, "gather-state.json"), JSON.stringify(state, null, 2));
    output(input.GITHUB_OUTPUT, "run", String(state.run));
    output(input.GITHUB_OUTPUT, "skip", String(state.skipReason !== ""));
    output(input.GITHUB_OUTPUT, "head_sha", headSha);
    output(input.GITHUB_OUTPUT, "context_dir", contextDir);
  };
  if (state.skipReason !== "") {
    console.log(`Skipping review: ${state.skipReason}`);
    return finish();
  }
  const changedLines = pull.additions + pull.deletions;
  if (snapshot.files.length !== pull.changed_files) {
    state.incompleteReason = `GitHub listed ${snapshot.files.length} of the PR's ${pull.changed_files} changed files (the file list caps at 3000); split the PR`;
    return finish();
  }
  if (changedLines > input.MAX_CHANGED_LINES) {
    state.incompleteReason = `the PR changes ${changedLines} lines, above the ${input.MAX_CHANGED_LINES}-line review limit; split it into smaller PRs`;
    return finish();
  }
  const cwd = input.WORKSPACE;
  if (git(cwd, ["rev-parse", "HEAD"]) !== headSha) throw new Error(`workspace is not checked out at the PR head ${headSha}`);
  const defaultBranch = pull.base.repo.default_branch;
  const trusted = await client.get(`/repos/${repo}/branches/${encodeURIComponent(defaultBranch)}`);
  state.trustedRef = trusted.commit.sha;
  for (const sha of [state.trustedRef, pull.base.sha])
    if (!hasCommit(cwd, sha)) throw new Error(`commit ${sha} is missing from the checkout; check out with fetch-depth: 0`);
  const mergeBase = git(cwd, ["merge-base", pull.base.sha, headSha]);
  writeFileSync(join(contextDir, "diff.patch"), git(cwd, ["diff", "--no-color", "--find-renames", mergeBase, headSha]) + "\n");
  writeFileSync(
    join(contextDir, "history.txt"),
    [
      `# Commits in this PR (${mergeBase.slice(0, 12)}..${headSha.slice(0, 12)})`,
      git(cwd, ["log", "--no-color", "--stat", "--format=commit %H%nAuthor: %an%nDate: %ad%n%n%B", `${mergeBase}..${headSha}`]),
      "",
      "# Recent history of each changed file before this PR",
      ...snapshot.files.filter((file) => file.status !== "added").slice(0, 200).map((file) => {
        const path = file.previous_filename ?? file.filename;
        let log = "";
        try {
          log = git(cwd, ["log", "--no-color", "-n", "5", "--format=%h %ad %s", "--date=short", mergeBase, "--", path]);
        } catch {
          log = "(no history)";
        }
        return `## ${path}
${log || "(no history)"}`;
      })
    ].join("\n") + "\n"
  );
  const loaded = new FileReviewPolicy({ home: join(input.KIT_HOME, "flight-rules") }).load({
    paths: snapshot.files.map((file) => file.filename)
  });
  state.charters = loaded.charters.map((charter) => charter.id);
  state.tierA = loaded.tierA;
  const rules = new FileReviewPolicy({ home: join(input.KIT_HOME, "flight-rules") }).repository({
    cwd,
    trustedRef: state.trustedRef,
    contextPath: input.CONTEXT_PATH
  });
  writeFileSync(join(contextDir, "method.md"), loaded.method);
  writeFileSync(join(contextDir, "contract.md"), loaded.contract);
  writeFileSync(join(contextDir, "charters.md"), loaded.charter);
  writeFileSync(
    join(contextDir, "tier-a.json"),
    JSON.stringify(
      loaded.charters.map((charter) => ({ charter: charter.id, language: charter.language, appliesTo: charter.appliesTo, tierA: charter.tierA })),
      null,
      2
    )
  );
  writeFileSync(
    join(contextDir, "repo-rules.md"),
    [
      `# Repository rules at trusted commit ${state.trustedRef} (${defaultBranch})`,
      "",
      rules.missing.length > 0 ? `Missing: ${rules.missing.join(", ")}` : "Missing: none",
      ...rules.sources.map((source) => `
## ${source.path}

${source.contents}`)
    ].join("\n")
  );
  const users = [
    ...snapshot.issueComments.map((comment) => comment.user),
    ...snapshot.reviewComments.map((comment) => comment.user),
    ...snapshot.reviews.map((review) => review.user)
  ].filter((user) => user !== null);
  const authority = await new GitHubCommenterAuthorityResolver({ client, repo, policy }).resolve(pull.user.id, users);
  const who = new Map(authority.map((entry) => [entry.id, entry]));
  const person = (user) => user === null ? null : who.get(user.id) ?? { login: user.login, id: user.id, human: userKind.isHuman(user), decides: false, basis: "unknown" };
  const lastSha = recovered.state?.sha;
  let commitsSince = "first review of this PR";
  if (lastSha !== void 0 && lastSha !== headSha) {
    try {
      const compare = await client.get(
        `/repos/${repo}/compare/${lastSha}...${headSha}`
      );
      commitsSince = compare.status === "ahead" ? compare.commits.map((commit) => ({ sha: commit.sha, message: commit.commit.message.split("\n")[0] })) : `history was rewritten since ${lastSha} (compare status ${compare.status})`;
    } catch {
      commitsSince = `history was rewritten since ${lastSha}; that commit is no longer reachable`;
    }
  } else if (lastSha === headSha) commitsSince = "no new commits since the last reviewed head";
  const priorFindings = recovered.records.map((entry) => {
    const location = entry.location;
    const thread = location.kind === "review_comment" ? snapshot.threads.find((candidate) => candidate.rootCommentId === location.comment_id) : void 0;
    const replies = location.kind === "review_comment" ? snapshot.reviewComments.filter((comment) => comment.in_reply_to_id === location.comment_id).map((comment) => ({
      comment_id: comment.id,
      url: comment.html_url,
      created_at: comment.created_at,
      author: person(comment.user),
      body: comment.body
    })) : "body finding: replies are in conversation.json";
    return {
      id: entry.record.finding.id,
      status: entry.record.status,
      record: entry.record,
      artifact: { ...location, url: entry.url },
      thread: thread && { thread_id: thread.id, resolved: thread.isResolved, resolved_by: thread.resolvedBy },
      replies
    };
  });
  writeFileSync(
    join(contextDir, "prior-findings.json"),
    JSON.stringify(
      { last_reviewed_sha: lastSha ?? null, commits_since: commitsSince, recovery_notes: recovered.notes, records: priorFindings },
      null,
      2
    )
  );
  writeFileSync(
    join(contextDir, "conversation.json"),
    JSON.stringify(
      {
        issue_comments: snapshot.issueComments.filter((comment) => comment.id !== recovered.summaryCommentId).map((comment) => ({ comment_id: comment.id, url: comment.html_url, created_at: comment.created_at, author: person(comment.user), body: comment.body })),
        reviews: snapshot.reviews.filter((review) => review.user?.id !== bot.id && review.body).map((review) => ({ review_id: review.id, state: review.state, url: review.html_url, author: person(review.user), body: review.body }))
      },
      null,
      2
    )
  );
  writeFileSync(
    join(contextDir, "pull-request.json"),
    JSON.stringify(
      {
        repository: repo,
        number: pull.number,
        url: pull.html_url,
        title: pull.title,
        body: pull.body,
        author: { login: pull.user.login, id: pull.user.id },
        head: { ref: pull.head.ref, sha: headSha },
        base: { ref: pull.base.ref, sha: pull.base.sha, merge_base: mergeBase, default_branch: defaultBranch },
        stacked: pull.base.ref !== defaultBranch,
        changed_lines: changedLines,
        files: snapshot.files.map(({ filename, status, additions, deletions, previous_filename }) => ({
          filename,
          status,
          additions,
          deletions,
          ...previous_filename ? { previous_filename } : {}
        }))
      },
      null,
      2
    )
  );
  let checks;
  try {
    checks = await new GitHubHeadChecksSource({ client, repo, runId: input.GITHUB_RUN_ID }).load(headSha);
  } catch (error) {
    console.log(`::warning::could not read CI state for the reviewer: ${error.message}`);
    checks = error;
  }
  writeFileSync(join(contextDir, "checks.json"), JSON.stringify(checksFile.build(checks, headSha, (/* @__PURE__ */ new Date()).toISOString()), null, 2));
  writeFileSync(
    join(contextDir, "authority.md"),
    `${decisionAuthority.describePolicy(policy, pull.user.login)}

Commenters:
${authority.map((entry) => `- @${entry.login} (id ${entry.id}): ${entry.human ? "human" : "bot"}, ${entry.decides ? "can decide" : "cannot decide"} (${entry.basis})`).join("\n")}
`
  );
  const prompt = readFileSync(join(input.KIT_HOME, "prompts", "reviewer.md"), "utf8").replaceAll("{{PR_NUMBER}}", String(pull.number)).replaceAll("{{REPOSITORY}}", repo).replaceAll("{{CONTEXT_DIR}}", contextDir).replaceAll("{{TRUSTED_REF}}", state.trustedRef).replaceAll("{{HEAD_SHA}}", headSha);
  state.run = true;
  output(input.GITHUB_OUTPUT, "prompt", prompt);
  output(input.GITHUB_OUTPUT, "schema", strictMode.quotableJson(strictMode.reviewerSchema(input.KIT_HOME)));
  finish();
}
main().catch((error) => {
  console.error(`::error::${error.message}`);
  process.exit(1);
});
