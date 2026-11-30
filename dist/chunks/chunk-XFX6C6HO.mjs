import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);
import {
  FindingRecordSchema,
  ReviewStateSchema,
  SeveritySchema,
  external_exports
} from "./chunk-DGDYEIGX.mjs";

// src/config/schemas/action-inputs/action-input-schemas.ts
var FailOnSchema = external_exports.enum(["not-approved", "incomplete", "never"]);
var BooleanFlagSchema = external_exports.string().default("false").transform((value) => value.trim().toLowerCase() === "true");
var BaseSchema = external_exports.object({
  GITHUB_REPOSITORY: external_exports.string().regex(/^[^/]+\/[^/]+$/),
  GH_TOKEN: external_exports.string().min(1),
  GITHUB_API_URL: external_exports.string().url().default("https://api.github.com"),
  GITHUB_GRAPHQL_URL: external_exports.string().url().default("https://api.github.com/graphql"),
  PR_NUMBER: external_exports.coerce.number().int().positive(),
  APP_SLUG: external_exports.string().min(1),
  KIT_HOME: external_exports.string().min(1),
  OUT_DIR: external_exports.string().min(1)
});
var GatherInputSchema = BaseSchema.extend({
  WORKSPACE: external_exports.string().min(1),
  CONTEXT_PATH: external_exports.string().min(1).default("CODE-REVIEW.md"),
  DECISION_OWNERS: external_exports.string().default(""),
  REQUIRE_DECISION_MAPPING: BooleanFlagSchema,
  SKIP_LABEL: external_exports.string().default(""),
  EVENT_NAME: external_exports.string().default(""),
  EXPECTED_HEAD_SHA: external_exports.string().default(""),
  SENDER_LOGIN: external_exports.string().default(""),
  MAX_CHANGED_LINES: external_exports.coerce.number().int().positive().default(2e4),
  GITHUB_RUN_ID: external_exports.string().default(""),
  GITHUB_OUTPUT: external_exports.string().min(1)
});
var PostInputSchema = BaseSchema.extend({
  REQUEST_CHANGES: BooleanFlagSchema,
  APPROVE: BooleanFlagSchema,
  FAIL_ON: FailOnSchema.default("not-approved"),
  LATE_FINDING_THRESHOLD: SeveritySchema.default("critical"),
  EXECUTION_FILE: external_exports.string().default(""),
  CLAUDE_OUTCOME: external_exports.string().default(""),
  DRY_RUN: BooleanFlagSchema,
  GITHUB_STEP_SUMMARY: external_exports.string().default(""),
  GITHUB_SERVER_URL: external_exports.string().url().default("https://github.com"),
  GITHUB_RUN_ID: external_exports.string().default(""),
  GITHUB_OUTPUT: external_exports.string().default(""),
  MODEL: external_exports.string().default("")
});

// src/config/services/action-environment/action-environment.ts
var ProcessActionEnvironment = class {
  gatherInput() {
    return GatherInputSchema.parse(process.env);
  }
  postInput() {
    return PostInputSchema.parse(process.env);
  }
};

// src/action-steps/services/gather-state/gather-state-file.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// src/action-steps/models/gather-state/gather-state.ts
var RecordEntrySchema = ReviewStateSchema.shape.records.element;
var ActionableEntrySchema = RecordEntrySchema.options[0];
var InformationalEntrySchema = RecordEntrySchema.options[1];
var GatherStateSchema = external_exports.object({
  prNumber: external_exports.number(),
  headSha: external_exports.string(),
  botId: external_exports.number(),
  run: external_exports.boolean(),
  skipReason: external_exports.string(),
  incompleteReason: external_exports.string().describe("Set when the pass must end INCOMPLETE without asking the reviewer."),
  trustedRef: external_exports.string(),
  charters: external_exports.array(external_exports.string()),
  tierA: external_exports.array(external_exports.string()),
  policy: external_exports.object({
    owners: external_exports.record(external_exports.string(), external_exports.array(external_exports.string())).describe("Exact `decision_owner` role to logins; `*` applies to every role without its own entry."),
    requireMapping: external_exports.boolean()
  }),
  recovered: external_exports.object({
    summaryCommentId: external_exports.number().nullable(),
    state: ReviewStateSchema.optional().transform((state) => state),
    records: external_exports.array(external_exports.object({ record: FindingRecordSchema, location: ActionableEntrySchema.shape.location, url: external_exports.string() })),
    informational: external_exports.array(InformationalEntrySchema),
    unrecovered: external_exports.array(ActionableEntrySchema).describe("Indexed records whose marker could not be read; carried forward verbatim so no blocker is dropped."),
    stateUnreadable: external_exports.boolean().describe("True when an earlier summary exists but its state could not be read; it must not be overwritten."),
    problems: external_exports.array(external_exports.string()),
    notes: external_exports.array(external_exports.string()).describe("Reconciled differences from a partial earlier post; worth reporting, not blocking.")
  }),
  summaryUrl: external_exports.string(),
  changesSinceReview: external_exports.string().nullable().describe("The `-U0` diff from the last reviewed head to the current head; empty when nothing changed, null when that head cannot be trusted (no recovered state, not a local ancestor, or an INCOMPLETE pass).")
});

// src/action-steps/services/gather-state/gather-state-errors.ts
var InvalidGatherStateErrorPropsSchema = external_exports.object({ file: external_exports.string(), detail: external_exports.string() });
var InvalidGatherStateError = class extends Error {
  file;
  constructor(props) {
    const { file, detail } = InvalidGatherStateErrorPropsSchema.parse(props);
    super(`gather state ${file} is invalid: ${detail}`);
    this.name = "InvalidGatherStateError";
    this.file = file;
  }
};

// src/action-steps/services/gather-state/gather-state-file.ts
var JsonGatherStateFilePropsSchema = external_exports.object({
  directory: external_exports.string().describe("The step output directory that holds `gather-state.json`.")
});
var JsonGatherStateFile = class {
  file;
  constructor(props) {
    this.file = join(JsonGatherStateFilePropsSchema.parse(props).directory, "gather-state.json");
  }
  write(state) {
    writeFileSync(this.file, JSON.stringify(state, null, 2));
  }
  read() {
    const parsed = GatherStateSchema.safeParse(JSON.parse(readFileSync(this.file, "utf8")));
    if (!parsed.success) throw new InvalidGatherStateError({ file: this.file, detail: external_exports.prettifyError(parsed.error) });
    return parsed.data;
  }
};

// src/action-steps/services/step-output/step-output.ts
import { appendFileSync } from "node:fs";
var GitHubStepOutputPropsSchema = external_exports.object({
  file: external_exports.string().describe("The file GitHub Actions reads step outputs from (`GITHUB_OUTPUT`).")
});
var GitHubStepOutput = class {
  props;
  constructor(props) {
    this.props = GitHubStepOutputPropsSchema.parse(props);
  }
  set(name, value) {
    const delimiter = `EOF_${Math.random().toString(36).slice(2)}`;
    appendFileSync(this.props.file, `${name}<<${delimiter}
${value}
${delimiter}
`);
  }
  setLine(name, value) {
    appendFileSync(this.props.file, `${name}=${value}
`);
  }
};

// src/ci/schemas/check-runs/check-run-wire-schemas.ts
var CheckRunWireSchema = external_exports.object({
  id: external_exports.number(),
  name: external_exports.string(),
  status: external_exports.string(),
  conclusion: external_exports.string().nullable(),
  html_url: external_exports.string().nullable(),
  details_url: external_exports.string().nullable(),
  completed_at: external_exports.string().nullable(),
  app: external_exports.object({ slug: external_exports.string() }).nullable()
}).transform((run) => ({
  id: run.id,
  name: run.name,
  status: run.status,
  conclusion: run.conclusion,
  htmlUrl: run.html_url,
  detailsUrl: run.details_url,
  completedAt: run.completed_at,
  app: run.app?.slug ?? null
}));
var CheckRunPageWireSchema = external_exports.object({ total_count: external_exports.number(), check_runs: external_exports.array(CheckRunWireSchema) }).transform((page) => ({ totalCount: page.total_count, checkRuns: page.check_runs }));
var CombinedStatusWireSchema = external_exports.object({
  state: external_exports.string(),
  total_count: external_exports.number(),
  statuses: external_exports.array(
    external_exports.object({ context: external_exports.string(), state: external_exports.string(), description: external_exports.string().nullable(), target_url: external_exports.string().nullable() }).transform((status) => ({ context: status.context, state: status.state, description: status.description, targetUrl: status.target_url }))
  )
}).transform((combined) => ({ state: combined.state, totalCount: combined.total_count, statuses: combined.statuses }));

// src/ci/services/verdict/checks-verdict.ts
var GitHubChecksVerdict = class _GitHubChecksVerdict {
  static passedConclusions = ["success", "neutral", "skipped"];
  isOwnRun(run, runId) {
    return runId !== "" && (run.detailsUrl?.includes(`/actions/runs/${runId}/`) ?? false);
  }
  isGreen(checks) {
    const pending = checks.runs.filter((run) => run.status !== "completed");
    if (pending.length > 0) return { green: false, reason: `${pending.map((run) => run.name).join(", ")} still running` };
    const failed = checks.runs.filter((run) => !_GitHubChecksVerdict.passedConclusions.includes(run.conclusion ?? ""));
    if (failed.length > 0) return { green: false, reason: `${failed.map((run) => run.name).join(", ")} did not pass` };
    if (checks.status.totalCount > 0 && checks.status.state !== "success")
      return { green: false, reason: `commit status is ${checks.status.state}` };
    return { green: true, reason: "" };
  }
};
var checksVerdict = new GitHubChecksVerdict();

// src/ci/services/head-checks/head-checks-source.ts
var GitHubHeadChecksSourcePropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().regex(/^[^/]+\/[^/]+$/).describe("The repository as owner/name."),
  runId: external_exports.string().default("").describe("This workflow run's id; its own jobs are left out. Empty keeps every run.")
});
var GitHubHeadChecksSource = class {
  props;
  constructor(props) {
    this.props = GitHubHeadChecksSourcePropsSchema.parse(props);
  }
  async load(sha) {
    const { client, repo, runId } = this.props;
    const runs = [];
    for (let page = 1; ; page++) {
      const { totalCount, checkRuns } = CheckRunPageWireSchema.parse(
        await client.get(`/repos/${repo}/commits/${sha}/check-runs?per_page=100&page=${page}`)
      );
      runs.push(...checkRuns);
      if (checkRuns.length === 0 || runs.length >= totalCount) break;
    }
    const status = CombinedStatusWireSchema.parse(await client.get(`/repos/${repo}/commits/${sha}/status?per_page=100`));
    return { runs: runs.filter((run) => !checksVerdict.isOwnRun(run, runId)), status };
  }
};

// src/github/services/client/client-errors.ts
var GitHubErrorPropsSchema = external_exports.object({
  status: external_exports.number(),
  method: external_exports.string(),
  path: external_exports.string(),
  detail: external_exports.string()
});
var GitHubError = class extends Error {
  status;
  method;
  path;
  detail;
  constructor(props) {
    const { status, method, path, detail } = GitHubErrorPropsSchema.parse(props);
    super(`GitHub ${method} ${path} failed with ${status}: ${detail}`);
    this.name = "GitHubError";
    this.status = status;
    this.method = method;
    this.path = path;
    this.detail = detail;
  }
};

// src/github/services/client/client.ts
var FetchGitHubClientPropsSchema = external_exports.object({
  token: external_exports.string(),
  apiUrl: external_exports.string(),
  graphqlUrl: external_exports.string(),
  dryRun: external_exports.boolean().default(false),
  log: external_exports.custom((value) => typeof value === "function").optional().describe("Receives one line per write that dry-run mode skipped.")
});
var FetchGitHubClient = class {
  props;
  dryRunId = 9e9;
  constructor(props) {
    this.props = FetchGitHubClientPropsSchema.parse(props);
  }
  get dryRun() {
    return this.props.dryRun;
  }
  async get(path, accept = "application/vnd.github+json") {
    const response = await this.request("GET", path, void 0, accept);
    return accept.includes("json") ? await response.json() : await response.text();
  }
  async paginate(path) {
    const items = [];
    let next = `${path}${path.includes("?") ? "&" : "?"}per_page=100`;
    while (next !== null) {
      const response = await this.request("GET", next);
      items.push(...await response.json());
      next = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get("link") ?? "")?.[1] ?? null;
    }
    return items;
  }
  async graphql(query, variables) {
    const response = await fetch(this.props.graphqlUrl, {
      method: "POST",
      headers: this.headers("application/json"),
      body: JSON.stringify({ query, variables })
    });
    const payload = await response.json();
    if (!response.ok || payload.errors?.length)
      throw new GitHubError({
        status: response.status,
        method: "POST",
        path: "graphql",
        detail: payload.errors?.map((error) => error.message).join("; ") ?? response.statusText
      });
    return payload.data;
  }
  async write(method, path, body) {
    if (this.dryRun) {
      this.props.log?.(`[dry-run] ${method} ${path} ${JSON.stringify(body ?? {}).slice(0, 400)}`);
      return { id: this.dryRunId++, node_id: "dry-run", html_url: "https://github.com/dry-run" };
    }
    const response = await this.request(method, path, body);
    return response.status === 204 ? {} : await response.json();
  }
  async writeGraphql(query, variables) {
    if (this.dryRun) {
      this.props.log?.(`[dry-run] graphql ${JSON.stringify(variables)}`);
      return void 0;
    }
    return this.graphql(query, variables);
  }
  /**
   * Retries a 429 and, except for POST, a 5xx. A POST that got a 5xx may have been applied anyway, and
   * re-sending it could publish a duplicate.
   */
  async request(method, path, body, accept) {
    const url = path.startsWith("http") ? path : `${this.props.apiUrl}${path}`;
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(url, {
        method,
        headers: this.headers(accept),
        body: body === void 0 ? void 0 : JSON.stringify(body)
      });
      if (response.ok) return response;
      const retryable = response.status === 429 || response.status >= 500 && method !== "POST";
      if (retryable && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1e3 * 2 ** attempt));
        continue;
      }
      throw new GitHubError({ status: response.status, method, path, detail: (await response.text()).slice(0, 2e3) });
    }
  }
  headers(accept = "application/vnd.github+json") {
    return {
      accept,
      authorization: `Bearer ${this.props.token}`,
      "content-type": "application/json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "flight-rules-review"
    };
  }
};

// src/pull-request/services/snapshot/pull-snapshot-source.ts
var GitHubPullSnapshotSourcePropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().regex(/^[^/]+\/[^/]+$/).describe("The repository as owner/name.").transform((full) => {
    const [owner = "", name = ""] = full.split("/");
    return { full, owner, name };
  })
});
var GitHubPullSnapshotSource = class _GitHubPullSnapshotSource {
  static threadsQuery = `query($owner:String!,$name:String!,$number:Int!,$cursor:String){
  repository(owner:$owner,name:$name){pullRequest(number:$number){reviewThreads(first:100,after:$cursor){
    pageInfo{hasNextPage endCursor}
    nodes{id isResolved resolvedBy{login databaseId __typename}
      comments(first:1){nodes{databaseId}}}}}}}`;
  props;
  constructor(props) {
    this.props = GitHubPullSnapshotSourcePropsSchema.parse(props);
  }
  async pull(number) {
    return this.props.client.get(`/repos/${this.props.repo.full}/pulls/${number}`);
  }
  async snapshot(number) {
    const { client, repo } = this.props;
    const [pull, files, issueComments, reviewComments, reviews, threads] = await Promise.all([
      this.pull(number),
      client.paginate(`/repos/${repo.full}/pulls/${number}/files`),
      client.paginate(`/repos/${repo.full}/issues/${number}/comments`),
      client.paginate(`/repos/${repo.full}/pulls/${number}/comments`),
      client.paginate(`/repos/${repo.full}/pulls/${number}/reviews`),
      this.threads(number)
    ]);
    return { pull, files, issueComments, reviewComments, reviews, threads };
  }
  async threads(number) {
    const { client, repo } = this.props;
    const threads = [];
    let cursor = null;
    do {
      const page = await client.graphql(_GitHubPullSnapshotSource.threadsQuery, {
        owner: repo.owner,
        name: repo.name,
        number,
        cursor
      });
      const connection = page.repository.pullRequest.reviewThreads;
      for (const node of connection.nodes)
        threads.push({
          id: node.id,
          isResolved: node.isResolved,
          resolvedBy: node.resolvedBy && {
            login: node.resolvedBy.login,
            databaseId: node.resolvedBy.databaseId,
            type: node.resolvedBy.__typename
          },
          rootCommentId: node.comments.nodes[0]?.databaseId ?? null
        });
      cursor = connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null;
    } while (cursor !== null);
    return threads;
  }
};

// src/review/publishing/models/follow-up-marker/follow-up-marker.ts
var FOLLOW_UP_MARKER = "<!-- flight-rules-review:potential-follow-up-issue -->";

// src/review/state/models/recovered-state/recovered-state.ts
var SUMMARY_MARKER = "<!-- flight-rules-review:summary -->";

export {
  JsonGatherStateFile,
  GitHubStepOutput,
  checksVerdict,
  GitHubHeadChecksSource,
  GitHubError,
  FetchGitHubClient,
  GitHubPullSnapshotSource,
  FOLLOW_UP_MARKER,
  SUMMARY_MARKER,
  ProcessActionEnvironment
};
