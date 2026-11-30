import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);
import {
  EvidenceReviewPlanner,
  FOLLOW_UP_MARKER,
  FetchGitHubClient,
  FlightRulesExtensionSchema,
  FollowUpBundleSchema,
  FollowUpBundles,
  GitHubError,
  GitHubHeadChecksSource,
  GitHubPullSnapshotSource,
  GitHubReviewVerifier,
  GitHubStepOutput,
  JsonGatherStateFile,
  JsonReviewCodec,
  LateFindingGate,
  ProcessActionEnvironment,
  SUMMARY_MARKER,
  SeveritySchema,
  UnifiedDiffChanges,
  checksVerdict,
  decisionAuthority,
  external_exports,
  reviewContract,
  strictMode
} from "./chunks/chunk-W3FZEZ5W.mjs";

// src/action-steps/services/review-posting/review-poster.ts
import { appendFileSync } from "node:fs";

// src/action-steps/services/gate-review/final-gate-review.ts
var GitHubFinalGateReviewPropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name."),
  prNumber: external_exports.number(),
  headSha: external_exports.string(),
  botId: external_exports.number(),
  approve: external_exports.boolean().describe("Submit an APPROVE review instead of only dismissing the change request."),
  pulls: external_exports.custom((value) => typeof value === "object" && value !== null),
  checks: external_exports.custom((value) => typeof value === "object" && value !== null),
  publisher: external_exports.custom((value) => typeof value === "object" && value !== null),
  log: external_exports.custom((value) => typeof value === "function")
});
var GitHubFinalGateReview = class {
  props;
  constructor(props) {
    this.props = GitHubFinalGateReviewPropsSchema.parse(props);
  }
  async submit(reviews) {
    const { pulls, prNumber, headSha } = this.props;
    const latest = await pulls.pull(prNumber);
    if (latest.head.sha !== headSha) return ["the PR head moved before the final gate review"];
    try {
      if (await this.approvalAllowed()) await this.approve();
      else await this.dismissChangeRequests(reviews);
      return [];
    } catch (error) {
      return [`could not submit the final gate review: ${error.message}`];
    }
  }
  async approvalAllowed() {
    if (!this.props.approve) return false;
    const ci = checksVerdict.isGreen(await this.props.checks.load(this.props.headSha));
    if (!ci.green) this.props.log(`::notice::approval withheld until CI is green (${ci.reason}); dismissing the change request instead`);
    return ci.green;
  }
  async approve() {
    const { client, repo, prNumber, headSha } = this.props;
    await client.write("POST", `/repos/${repo}/pulls/${prNumber}/reviews`, {
      commit_id: headSha,
      event: "APPROVE",
      body: `**flight-rules review** of \`${headSha.slice(0, 7)}\`: nothing blocking is open.`
    });
  }
  async dismissChangeRequests(reviews) {
    const { client, repo, prNumber, headSha, botId, publisher } = this.props;
    for (const stale of publisher.activeChangesRequested(reviews, botId))
      await client.write("PUT", `/repos/${repo}/pulls/${prNumber}/reviews/${stale.id}/dismissals`, {
        message: `Resolved at ${headSha.slice(0, 7)}: nothing blocking is open.`,
        event: "DISMISS"
      });
  }
};

// src/authority/services/review-verifier/review-verifier.ts
var ActionReviewVerifierPropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name."),
  prNumber: external_exports.number(),
  prAuthorId: external_exports.number(),
  policy: external_exports.custom((value) => typeof value === "object" && value !== null)
});
var ActionReviewVerifier = class {
  props;
  base;
  inner;
  constructor(props) {
    this.props = ActionReviewVerifierPropsSchema.parse(props);
    const { client } = this.props;
    this.base = {
      repo: this.props.repo,
      prNumber: this.props.prNumber,
      prAuthorId: this.props.prAuthorId,
      requireMapping: this.props.policy.requireMapping,
      api: {
        get: (path) => client.get(path),
        graphql: async (query, variables) => ({
          data: await client.graphql(query, variables)
        })
      }
    };
    this.inner = new GitHubReviewVerifier({ ...this.base, owners: {} });
  }
  verify(evidence, headSha) {
    return this.inner.verify(evidence, headSha);
  }
  dismissal(evidence) {
    return this.inner.dismissal(evidence);
  }
  authorize(answer, finding) {
    if (finding.type !== "decide") return this.inner.authorize(answer, finding);
    const owners = decisionAuthority.ownersFor(this.props.policy, finding.decision_owner);
    const verifier = new GitHubReviewVerifier({
      ...this.base,
      owners: owners === void 0 ? {} : { [finding.decision_owner]: owners }
    });
    return verifier.authorize(answer, finding);
  }
};

// src/review/result/services/transcript/transcript-reader.ts
import { existsSync, readFileSync } from "node:fs";

// src/review/result/schemas/transcript/transcript-message-schemas.ts
var EpochSchema = external_exports.number().positive().transform((value) => new Date(value > 1e12 ? value : value * 1e3)).refine((date) => !Number.isNaN(date.getTime()), "not a valid timestamp");
var RateLimitEventWireSchema = external_exports.object({
  type: external_exports.literal("rate_limit_event"),
  rate_limit_info: external_exports.object({
    status: external_exports.string(),
    resetsAt: EpochSchema.optional().catch(void 0),
    rateLimitType: external_exports.string().optional().catch(void 0)
  })
}).transform((event) => ({
  status: event.rate_limit_info.status,
  resetsAt: event.rate_limit_info.resetsAt,
  limitType: event.rate_limit_info.rateLimitType
}));
var AssistantMessageWireSchema = external_exports.object({ type: external_exports.literal("assistant"), error: external_exports.string().optional() }).transform((message) => ({ error: message.error }));
var ResultMessageWireSchema = external_exports.object({
  type: external_exports.literal("result"),
  subtype: external_exports.string().optional(),
  is_error: external_exports.boolean().optional(),
  result: external_exports.string().optional(),
  errors: external_exports.array(external_exports.string()).optional().catch(void 0),
  structured_output: external_exports.unknown().optional()
}).transform((message) => ({
  subtype: message.subtype,
  isError: message.is_error ?? false,
  text: message.result,
  errors: message.errors ?? [],
  structuredOutput: message.structured_output
}));

// src/review/result/services/usage-limit/usage-limit-detector.ts
var ClaudeUsageLimitDetector = class _ClaudeUsageLimitDetector {
  static limitWording = /hit your (?:\w+ )?limit|usage limit reached/i;
  static legacyEpoch = /usage limit reached\|(\d{9,13})/i;
  /** Reset wording is echoed into a PR comment, so only plain time characters are kept. */
  static resetWording = /\bresets\s+(?:at\s+)?([\w :.,()+/-]{1,40})/i;
  detect(messages) {
    const event = this.latest(messages, (message) => RateLimitEventWireSchema.safeParse(message));
    const assistant = this.latest(messages, (message) => AssistantMessageWireSchema.safeParse(message));
    const result = this.latest(messages, (message) => ResultMessageWireSchema.safeParse(message));
    const resultText = [result?.text ?? "", ...result?.errors ?? []].join("\n");
    const rejected = event?.status === "rejected" ? event : void 0;
    const assistantLimited = assistant?.error === "rate_limit";
    const textLimited = _ClaudeUsageLimitDetector.limitWording.test(resultText);
    if (rejected === void 0 && !assistantLimited && !textLimited) return void 0;
    const legacy = resultText.match(_ClaudeUsageLimitDetector.legacyEpoch)?.[1];
    const legacyDate = legacy === void 0 ? void 0 : EpochSchema.safeParse(Number(legacy));
    const resetsAt = rejected?.resetsAt ?? (legacyDate?.success ? legacyDate.data : void 0);
    const resetText = resetsAt === void 0 ? resultText.match(_ClaudeUsageLimitDetector.resetWording)?.[1]?.trim() : void 0;
    return { resetsAt, resetText: resetText || void 0, limitType: rejected?.limitType };
  }
  latest(messages, parse) {
    for (const message of [...messages].reverse()) {
      const parsed = parse(message);
      if (parsed.success) return parsed.data;
    }
    return void 0;
  }
};
var usageLimitDetector = new ClaudeUsageLimitDetector();

// src/review/result/services/transcript/transcript-reader.ts
var ClaudeTranscriptReader = class {
  read(file) {
    if (file === "" || !existsSync(file)) return { ok: false, reason: "the reviewer produced no execution transcript" };
    let messages;
    try {
      messages = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      return { ok: false, reason: "the reviewer transcript is not valid JSON" };
    }
    if (!Array.isArray(messages)) return { ok: false, reason: "the reviewer transcript is not a message list" };
    const transcript = messages;
    const result = this.finalResult(transcript);
    if (result === void 0) return this.failed(transcript, "the reviewer did not finish (no result message)");
    if (result.subtype && result.subtype !== "success") return this.failed(transcript, `the reviewer ended with ${result.subtype}`);
    if (result.isError) {
      const detail = (result.text ?? "").replace(/[`<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
      return this.failed(transcript, `the reviewer session ended with an error${detail === "" ? "" : `: \`${detail}\``}`);
    }
    if (result.structuredOutput === void 0 || result.structuredOutput === null)
      return this.failed(transcript, "the reviewer returned no structured review");
    return { ok: true, output: result.structuredOutput };
  }
  finalResult(transcript) {
    for (const message of [...transcript].reverse()) {
      const parsed = ResultMessageWireSchema.safeParse(message);
      if (parsed.success) return parsed.data;
    }
    return void 0;
  }
  failed(transcript, reason) {
    const usageLimit = usageLimitDetector.detect(transcript);
    return usageLimit === void 0 ? { ok: false, reason } : { ok: false, reason, usageLimit };
  }
};
var transcriptReader = new ClaudeTranscriptReader();

// src/review/result/services/usage-limit/usage-limit-notice.ts
var MarkdownUsageLimitNotice = class _MarkdownUsageLimitNotice {
  static limitNames = {
    five_hour: "five-hour",
    seven_day: "weekly",
    seven_day_opus: "weekly Opus",
    seven_day_sonnet: "weekly Sonnet",
    seven_day_overage_included: "weekly",
    overage: "extra-usage"
  };
  title = "Incomplete: Claude usage limit reached";
  describe(limit) {
    const reset = this.resetPhrase(limit);
    return `the reviewer hit the Claude ${this.limitName(limit)} limit${reset === void 0 ? "" : `; it resets ${reset}`}`;
  }
  render(limit, runUrl) {
    const reset = this.resetPhrase(limit);
    return [
      `The Claude subscription behind this review hit its ${this.limitName(limit)} limit before the reviewer could finish, so this pass reviewed nothing. Open findings below still stand.`,
      "",
      `**Resets:** ${reset ?? "unknown. Claude Code did not report a reset time"}`,
      "",
      runUrl === void 0 ? "**Rerun** the review workflow once the limit resets." : `[**Rerun the review**](${runUrl}) once the limit resets: open the run and choose **Re-run all jobs**.`
    ];
  }
  limitName(limit) {
    const name = limit.limitType === void 0 ? void 0 : _MarkdownUsageLimitNotice.limitNames[limit.limitType];
    return name === void 0 ? "usage" : `${name} usage`;
  }
  resetPhrase(limit) {
    if (limit.resetsAt !== void 0) return `${limit.resetsAt.toISOString().slice(0, 16).replace("T", " ")} UTC`;
    return limit.resetText;
  }
};
var usageLimitNotice = new MarkdownUsageLimitNotice();

// src/review/result/services/validation/review-validator.ts
var ReviewValidationRequestSchema = external_exports.object({
  output: external_exports.unknown().describe("The reviewer's structured output, not yet parsed."),
  openFindingIds: external_exports.array(external_exports.string()).describe("IDs of the earlier findings the reviewer may still answer."),
  tierA: external_exports.array(external_exports.string()),
  charters: external_exports.array(external_exports.string())
});
var StrictReviewValidator = class {
  validate(request) {
    const { output, openFindingIds, tierA, charters } = ReviewValidationRequestSchema.parse(request);
    const candidate = reviewContract.parse(output);
    const open = new Set(openFindingIds);
    const problems = [];
    for (const entry of candidate.prior_findings.filter((prior) => !open.has(prior.id)))
      problems.push(`the reviewer returned an entry for unknown or closed finding ${entry.id}`);
    const review = { ...candidate, prior_findings: candidate.prior_findings.filter((entry) => open.has(entry.id)) };
    problems.push(...strictMode.problems({ review, tierA, charters }));
    return { review, problems };
  }
};
var reviewValidator = new StrictReviewValidator();

// src/action-steps/services/review-evaluation/review-evaluator.ts
var TranscriptReviewEvaluatorPropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name."),
  pulls: external_exports.custom((value) => typeof value === "object" && value !== null),
  log: external_exports.custom((value) => typeof value === "function"),
  lateFindings: external_exports.custom((value) => typeof value === "object" && value !== null),
  lateFindingThreshold: SeveritySchema.describe("New findings on lines the PR already had are deferred when they rank below this severity.")
});
var TranscriptReviewEvaluator = class {
  props;
  constructor(props) {
    this.props = TranscriptReviewEvaluatorPropsSchema.parse(props);
  }
  async evaluate(gathered, executionFile, changes) {
    const evaluated = {
      review: void 0,
      records: gathered.recovered.records.map((entry) => entry.record),
      added: [],
      deferred: [],
      outcome: "INCOMPLETE",
      usageLimit: void 0,
      problems: []
    };
    if (gathered.incompleteReason !== "") return evaluated;
    const execution = transcriptReader.read(executionFile);
    if (!execution.ok && execution.usageLimit !== void 0) {
      evaluated.usageLimit = execution.usageLimit;
      this.props.log(`::warning::${usageLimitNotice.describe(execution.usageLimit)}`);
    } else if (!execution.ok) {
      evaluated.problems.push(execution.reason);
    } else {
      try {
        await this.plan(gathered, execution.output, changes, evaluated);
      } catch (error) {
        evaluated.problems.push(`the review result was rejected: ${error.message}`);
      }
    }
    return evaluated;
  }
  async plan(gathered, output, changes, evaluated) {
    const open = gathered.recovered.records.filter((entry) => entry.record.status === "open").map((entry) => entry.record.finding.id);
    const validated = reviewValidator.validate({ output, openFindingIds: open, tierA: gathered.tierA, charters: gathered.charters });
    evaluated.problems.push(...validated.problems);
    const { review, deferred } = this.props.lateFindings.split({ review: validated.review, changes, threshold: this.props.lateFindingThreshold });
    evaluated.review = review;
    evaluated.deferred = deferred;
    const planner = new EvidenceReviewPlanner({
      verifier: new ActionReviewVerifier({
        client: this.props.client,
        repo: this.props.repo,
        prNumber: gathered.prNumber,
        prAuthorId: (await this.props.pulls.pull(gathered.prNumber)).user.id,
        policy: gathered.policy
      })
    });
    const plan = await planner.plan({ review, records: evaluated.records, headSha: gathered.headSha });
    evaluated.records = plan.records;
    evaluated.added = plan.informational;
    evaluated.outcome = plan.outcome;
    evaluated.problems.push(...plan.problems);
  }
};

// src/action-steps/services/summary-saving/summary-saver.ts
var GitHubSummarySaverPropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name."),
  prNumber: external_exports.number(),
  summaryCommentId: external_exports.number().nullable().describe("The existing summary comment, or null when this is the first pass.")
});
var GitHubSummarySaver = class {
  props;
  summaryCommentId;
  constructor(props) {
    this.props = GitHubSummarySaverPropsSchema.parse(props);
    this.summaryCommentId = this.props.summaryCommentId;
  }
  async save(body) {
    const { client, repo, prNumber } = this.props;
    try {
      if (this.summaryCommentId !== null) await client.write("PATCH", `/repos/${repo}/issues/comments/${this.summaryCommentId}`, { body });
      else this.summaryCommentId = (await client.write("POST", `/repos/${repo}/issues/${prNumber}/comments`, { body })).id;
      return { saved: true };
    } catch (error) {
      return { saved: false, problem: `could not save the summary and state: ${error.message}` };
    }
  }
};

// src/review/publishing/schemas/follow-up-body/follow-up-body-schema.ts
var FollowUpBodySchema = external_exports.string().transform((body, ctx) => {
  const fenced = /^(`{3,})json\n([\s\S]*?)\n\1[ \t]*$/m.exec(body);
  if (fenced === null) {
    ctx.issues.push({ code: "custom", message: "it has no fenced json block", input: body });
    return external_exports.NEVER;
  }
  try {
    return JSON.parse(fenced[2]);
  } catch (error) {
    ctx.issues.push({ code: "custom", message: `its json block is not valid json (${error.message})`, input: body });
    return external_exports.NEVER;
  }
}).pipe(FollowUpBundleSchema);

// src/review/publishing/services/follow-up-comment/follow-up-renderer.ts
var MarkdownFollowUpRenderer = class _MarkdownFollowUpRenderer {
  static maxBodyLength = 6e4;
  static separator = "\n\n";
  static intro = "Potential follow-up issues: findings deferred from this pull request. The JSON block below is the machine-readable list.";
  render(bundle) {
    const separator = _MarkdownFollowUpRenderer.separator;
    const head = [FOLLOW_UP_MARKER, _MarkdownFollowUpRenderer.intro];
    const json = this.jsonBlock(bundle);
    const fixed = [...head, json].join(separator);
    const room = _MarkdownFollowUpRenderer.maxBodyLength - 1 - fixed.length - separator.length;
    const list = this.list(bundle.entries, room);
    return [...head, ...list === "" ? [] : [list], json].join(separator);
  }
  /** Returns the list at most `room` characters long, cut with a note when needed, or empty when not even the note fits. */
  list(entries, room) {
    const items = entries.map((entry) => this.item(entry));
    const whole = items.join("\n");
    if (whole.length <= room) return whole;
    if (this.truncationNote(items.length).length > room) return "";
    const kept = [];
    let used = 0;
    for (const item of items) {
      const note = this.truncationNote(items.length - kept.length - 1);
      if (used + item.length + 1 + note.length > room) break;
      kept.push(item);
      used += item.length + 1;
    }
    return [...kept, this.truncationNote(items.length - kept.length)].join("\n");
  }
  truncationNote(omitted) {
    return `_The list is cut here: ${omitted} more entr${omitted === 1 ? "y is" : "ies are"} in the JSON block._`;
  }
  item(entry) {
    const range = entry.start_line === void 0 || entry.start_line === entry.line ? `${entry.line}` : `${entry.start_line}-${entry.line}`;
    const head = `- \`${this.prose(entry.path).replaceAll("`", "'")}:${range}\` ${entry.severity ?? "unrated"}: ${this.prose(entry.subject)}`;
    if (entry.details === void 0 || entry.details.trim() === "") return head;
    const details = this.escapeAngles(entry.details).split(/\r?\n/).map((line) => `  > ${line}`).join("\n");
    return `${head}
${details}`;
  }
  jsonBlock(bundle) {
    const json = JSON.stringify(bundle, null, 2).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
    const longestRun = Math.max(0, ...(json.match(/`+/g) ?? []).map((run) => run.length));
    const fence = "`".repeat(Math.max(3, longestRun + 1));
    return `${fence}json
${json}
${fence}`;
  }
  prose(text) {
    return this.escapeAngles(text.replace(/\s+/g, " ").trim());
  }
  escapeAngles(text) {
    return text.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }
};

// src/review/publishing/services/follow-up-comment/follow-up-comment.ts
var GitHubFollowUpCommentPropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name."),
  botId: external_exports.number().describe("The App's own user id; only comments it wrote are trusted.")
});
var GitHubFollowUpComment = class _GitHubFollowUpComment {
  static marker = FOLLOW_UP_MARKER;
  props;
  renderer = new MarkdownFollowUpRenderer();
  bundles = new FollowUpBundles();
  constructor(props) {
    this.props = GitHubFollowUpCommentPropsSchema.parse(props);
  }
  render(bundle) {
    return this.renderer.render(bundle);
  }
  read(snapshot) {
    const own = snapshot.issueComments.filter((comment) => comment.user?.id === this.props.botId && (comment.body ?? "").trimStart().startsWith(_GitHubFollowUpComment.marker)).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const latest = own[0];
    if (latest === void 0) return { commentId: null, bundle: { version: 1, entries: [] }, unreadable: false, problems: [], notes: [] };
    const notes = own.length > 1 ? [`found ${own.length} follow-up comments; using the most recently updated`] : [];
    const parsed = FollowUpBodySchema.safeParse(latest.body ?? "");
    if (!parsed.success) {
      const reason = parsed.error.issues.map((issue) => issue.message).join("; ");
      return {
        commentId: latest.id,
        bundle: { version: 1, entries: [] },
        unreadable: true,
        problems: [`follow-up comment ${latest.html_url} has an unreadable bundle (${reason}); repair or delete it`],
        notes
      };
    }
    return { commentId: latest.id, bundle: parsed.data, unreadable: false, problems: [], notes };
  }
  async save(prNumber, commentId, bundle) {
    const { client, repo } = this.props;
    const body = this.render(bundle);
    if (body.length >= MarkdownFollowUpRenderer.maxBodyLength)
      return {
        saved: false,
        problem: `the follow-up comment is ${body.length} characters for ${bundle.entries.length} entries, over the ${MarkdownFollowUpRenderer.maxBodyLength} limit; it was not written`
      };
    try {
      if (commentId !== null) {
        await client.write("PATCH", `/repos/${repo}/issues/comments/${commentId}`, { body });
        return { saved: true, commentId };
      }
      const created = await client.write("POST", `/repos/${repo}/issues/${prNumber}/comments`, { body });
      return { saved: true, commentId: created.id };
    } catch (error) {
      return { saved: false, problem: `could not save the follow-up comment: ${error.message}` };
    }
  }
  async upsert(snapshot, incoming) {
    const existing = this.read(snapshot);
    if (existing.unreadable) return { saved: false, problem: existing.problems.join("; ") };
    const merged = this.bundles.merge(existing.bundle, incoming);
    return this.save(snapshot.pull.number, existing.commentId, merged);
  }
};

// src/review/publishing/services/body-chunks/review-body-chunker.ts
var BODY_BUDGET = 6e4;
var SizedReviewBodyChunker = class {
  shortSha(sha) {
    return sha.slice(0, 7);
  }
  chunkBodies(header, rendered) {
    const chunks = [];
    let current = [];
    let size = header.length;
    for (const block of rendered) {
      if (current.length > 0 && size + block.length + 7 > BODY_BUDGET) {
        chunks.push([header, ...current].join("\n\n---\n\n"));
        current = [];
        size = header.length;
      }
      current.push(block);
      size += block.length + 7;
    }
    if (current.length > 0) chunks.push([header, ...current].join("\n\n---\n\n"));
    return chunks;
  }
};
var reviewBodyChunker = new SizedReviewBodyChunker();

// src/review/publishing/services/thread-resolution/thread-resolver.ts
var GitHubThreadResolver = class {
  codec = new JsonReviewCodec();
  markerId(body) {
    try {
      return this.codec.parseFinding(body ?? "")?.finding.id;
    } catch {
      return void 0;
    }
  }
  markerRoots(snapshot, botId) {
    const roots = /* @__PURE__ */ new Map();
    for (const comment of snapshot.reviewComments) {
      if (comment.user?.id !== botId || comment.in_reply_to_id !== void 0) continue;
      const id = this.markerId(comment.body);
      if (id !== void 0) roots.set(id, [...roots.get(id) ?? [], comment.id]);
    }
    return roots;
  }
  threadsFor(threads, roots, findingId, location) {
    const ids = new Set(roots.get(findingId) ?? []);
    if (location.kind === "review_comment") ids.add(location.comment_id);
    return threads.filter((thread) => !thread.isResolved && thread.rootCommentId !== null && ids.has(thread.rootCommentId)).map((thread) => thread.id);
  }
  queuedResolutions(snapshot, botId, published) {
    const resolutions = [];
    const roots = this.markerRoots(snapshot, botId);
    for (const entry of published) {
      if (entry.record.status === "open") continue;
      for (const thread of this.threadsFor(snapshot.threads, roots, entry.record.finding.id, entry.location))
        if (!resolutions.includes(thread)) resolutions.push(thread);
    }
    return resolutions;
  }
  async resolveThreads(client, threadIds) {
    const problems = [];
    for (const threadId of threadIds) {
      try {
        await client.writeGraphql("mutation($id:ID!){resolveReviewThread(input:{threadId:$id}){thread{id}}}", { id: threadId });
      } catch (error) {
        problems.push(`could not resolve thread ${threadId}: ${error.message}`);
      }
    }
    return problems;
  }
};
var threadResolver = new GitHubThreadResolver();

// src/review/publishing/services/finding-posting/finding-poster.ts
var GitHubFindingPosterPropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name."),
  log: external_exports.custom((value) => typeof value === "function")
});
var GitHubFindingPoster = class {
  codec = new JsonReviewCodec();
  props;
  constructor(props) {
    this.props = GitHubFindingPosterPropsSchema.parse(props);
  }
  async postFileLevel(record, path, target, state) {
    const { client, repo, log } = this.props;
    let comment;
    try {
      comment = await client.write("POST", `/repos/${repo}/pulls/${target.number}/comments`, {
        body: this.codec.render(record),
        commit_id: target.headSha,
        path,
        subject_type: "file"
      });
    } catch (error) {
      const found = await this.findCreatedComment(record, target, state);
      if (found === null) return "unknown";
      if (found === void 0) {
        log(`file-level comment for ${record.finding.id} failed, moving it to the review body: ${error.message}`);
        return "failed";
      }
      log(`file-level comment for ${record.finding.id} reported an error but was created: ${error.message}`);
      comment = found;
    }
    state.knownComments.add(comment.id);
    state.published.push({ record, location: { kind: "review_comment", comment_id: comment.id }, url: comment.html_url });
    return "posted";
  }
  async submitReview(submission, state) {
    const { inline, body } = submission;
    let attempt = await this.postChunks(inline, body, submission, state);
    if (attempt.failed === 0 && attempt.unknown !== true && inline.length > 0 && attempt.error instanceof GitHubError && attempt.error.status === 422) {
      this.props.log(`inline review rejected (${attempt.error.detail}); retrying with file-level placement`);
      const demoted = [...body];
      for (const { record, placement } of inline)
        if (await this.postFileLevel(record, placement.path, submission.target, state) === "failed") demoted.push(record);
      attempt = await this.postChunks([], demoted, submission, state);
    }
    if (attempt.failed >= 0) state.problems.push(`could not submit the findings review: ${attempt.error.message}`);
  }
  /** Posts chunks in order and stops at the first failure, so nothing already posted is replayed. */
  async postChunks(comments, bodyRecords, submission, state) {
    const { client, repo, log } = this.props;
    const { target, header } = submission;
    const chunks = reviewBodyChunker.chunkBodies(header, bodyRecords.map((record) => this.codec.render(record)));
    if (chunks.length === 0) chunks.push(header);
    for (const [position, chunk] of chunks.entries()) {
      let review;
      try {
        review = await client.write("POST", `/repos/${repo}/pulls/${target.number}/reviews`, {
          commit_id: target.headSha,
          event: position === chunks.length - 1 ? submission.event : "COMMENT",
          body: chunk,
          comments: position === 0 ? comments.map(({ record, placement }) => this.inlineComment(placement, this.codec.render(record))) : []
        });
      } catch (error) {
        const found = await this.findCreatedReview(chunk, target, state);
        if (found === null || found === void 0) return { failed: position, error, unknown: found === null };
        log(`review ${found.id} was created although GitHub reported an error: ${error.message}`);
        review = found;
      }
      state.knownReviews.add(review.id);
      for (const record of bodyRecords)
        if (chunk.includes(`"id":"${record.finding.id}"`)) this.index(state, record, { kind: "review_body", review_id: review.id }, review.html_url);
      if (position === 0 && comments.length > 0) await this.indexInlineComments(comments, review, target, state);
    }
    return { failed: -1 };
  }
  async indexInlineComments(comments, review, target, state) {
    const { client, repo } = this.props;
    const posted = client.dryRun ? comments.map(({ record }, offset) => ({ id: review.id + offset + 1, body: this.codec.render(record), html_url: review.html_url })) : await client.paginate(`/repos/${repo}/pulls/${target.number}/reviews/${review.id}/comments`);
    for (const comment of posted) {
      const record = this.codec.parseFinding(comment.body ?? "");
      const match = record && comments.find((candidate) => candidate.record.finding.id === record.finding.id);
      if (match) this.index(state, match.record, { kind: "review_comment", comment_id: comment.id }, comment.html_url);
    }
  }
  index(state, record, location, url) {
    if (!state.published.some((entry) => entry.record.finding.id === record.finding.id)) state.published.push({ record, location, url });
  }
  findCreatedReview(body, target, state) {
    return this.findCreated(
      "review",
      `/repos/${this.props.repo}/pulls/${target.number}/reviews`,
      (review) => !state.knownReviews.has(review.id) && review.user?.id === target.botId && review.commit_id === target.headSha && (review.body ?? "").trim() === body.trim()
    );
  }
  findCreatedComment(record, target, state) {
    return this.findCreated(
      "comment",
      `/repos/${this.props.repo}/pulls/${target.number}/comments`,
      (comment) => !state.knownComments.has(comment.id) && comment.user?.id === target.botId && comment.in_reply_to_id === void 0 && threadResolver.markerId(comment.body) === record.finding.id
    );
  }
  /**
   * GitHub can answer a write with an error (a 422 "An internal error occurred, please try again", or a
   * 5xx) after it created the review or comment, and reposting would publish the finding twice. Finds such
   * an artifact; `null` means the lookup itself failed, so nothing may be reposted.
   */
  async findCreated(what, path, match) {
    const { client, log } = this.props;
    if (client.dryRun) return void 0;
    try {
      return (await client.paginate(path)).find(match);
    } catch (error) {
      log(`could not check whether the failed ${what} was created: ${error.message}`);
      return null;
    }
  }
  inlineComment(placement, body) {
    return {
      path: placement.path,
      line: placement.line,
      side: "RIGHT",
      ...placement.startLine !== void 0 ? { start_line: placement.startLine, start_side: "RIGHT" } : {},
      body
    };
  }
};

// src/review/publishing/services/placement/finding-placement.ts
var DiffFindingPlacement = class {
  commentableLines(patch) {
    const hunks = [];
    if (patch === void 0) return { hunks };
    let current = null;
    let right = 0;
    for (const line of patch.split("\n")) {
      const header = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (header) {
        current = [];
        hunks.push(current);
        right = Number(header[1]);
        continue;
      }
      if (current === null || line.startsWith("\\")) continue;
      if (line.startsWith("-")) continue;
      current.push(right);
      right++;
    }
    return { hunks };
  }
  place(finding, files) {
    const file = files.get(finding.path);
    if (finding.path === "" || file === void 0) return { kind: "body" };
    if (finding.line > 0) {
      const hunk = file.hunks.find((lines) => lines.includes(finding.line));
      if (hunk !== void 0) {
        const start = finding.start_line;
        if (start !== void 0 && start > 0 && start < finding.line && hunk.includes(start))
          return { kind: "inline", path: finding.path, line: finding.line, startLine: start };
        return { kind: "inline", path: finding.path, line: finding.line };
      }
    }
    return { kind: "file", path: finding.path };
  }
  hunkIndex(files) {
    return new Map(
      files.filter((file) => file.status !== "removed").map((file) => [file.filename, this.commentableLines(file.patch)])
    );
  }
};
var findingPlacement = new DiffFindingPlacement();

// src/review/publishing/services/record-updates/record-updater.ts
var GitHubRecordUpdaterPropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name.")
});
var GitHubRecordUpdater = class _GitHubRecordUpdater {
  static findingSeparator = "\n\n---\n\n";
  codec = new JsonReviewCodec();
  props;
  constructor(props) {
    this.props = GitHubRecordUpdaterPropsSchema.parse(props);
  }
  async apply(input, state) {
    const { client, repo } = this.props;
    const number = input.snapshot.pull.number;
    const recoveredById = new Map(input.recovered.map((entry) => [entry.record.finding.id, entry]));
    const entries = new Map(input.priorEntries.map((entry) => [entry.id, entry]));
    const bodyGroups = /* @__PURE__ */ new Map();
    for (const next of input.planned) {
      const prior = recoveredById.get(next.finding.id);
      if (prior === void 0) continue;
      const entry = entries.get(next.finding.id);
      const update = {
        prior,
        next,
        changed: JSON.stringify(prior.record) !== JSON.stringify(next),
        reply: this.transitionReply(prior.record, next, entry, input.headSha),
        reason: entry?.reason ?? ""
      };
      if (prior.location.kind === "review_body") {
        bodyGroups.set(prior.location.review_id, [...bodyGroups.get(prior.location.review_id) ?? [], update]);
        continue;
      }
      if (update.changed) {
        try {
          await client.write("PATCH", `/repos/${repo}/pulls/comments/${prior.location.comment_id}`, { body: this.codec.render(next) });
        } catch (error) {
          state.problems.push(`could not persist the update to ${next.finding.id}: ${error.message}`);
          this.keep(update, state);
          continue;
        }
      }
      this.accept(update, state);
      await this.reply(update, number, state);
    }
    for (const [reviewId, updates] of bodyGroups) await this.updateReviewBody(reviewId, updates, input.snapshot, state);
  }
  async updateReviewBody(reviewId, updates, snapshot, state) {
    const { client, repo } = this.props;
    const number = snapshot.pull.number;
    const separator = _GitHubRecordUpdater.findingSeparator;
    if (!updates.some((update) => update.changed)) {
      for (const update of updates) {
        this.accept(update, state);
        await this.reply(update, number, state);
      }
      return;
    }
    const original = snapshot.reviews.find((review) => review.id === reviewId);
    const header = (original?.body ?? "").split(separator)[0] ?? "";
    try {
      await client.write("PUT", `/repos/${repo}/pulls/${number}/reviews/${reviewId}`, {
        body: [header, ...updates.map((update) => this.codec.render(update.next))].join(separator)
      });
      for (const update of updates) {
        this.accept(update, state);
        await this.reply(update, number, state);
      }
    } catch (error) {
      state.problems.push(`could not update the findings in review ${reviewId}: ${error.message}`);
      for (const update of updates) this.keep(update, state);
    }
  }
  accept(update, state) {
    state.published.push({ record: update.next, location: update.prior.location, url: update.prior.url });
    if (update.changed)
      state.transitions.push({
        id: update.next.finding.id,
        from: update.prior.record.status,
        to: update.next.status,
        updated: JSON.stringify(update.prior.record.finding) !== JSON.stringify(update.next.finding),
        reason: update.reason
      });
  }
  keep(update, state) {
    state.published.push({ record: update.prior.record, location: update.prior.location, url: update.prior.url });
  }
  async reply(update, number, state) {
    if (update.reply === null) return;
    const { client, repo } = this.props;
    const location = update.prior.location;
    try {
      if (location.kind === "review_comment")
        await client.write("POST", `/repos/${repo}/pulls/${number}/comments/${location.comment_id}/replies`, { body: update.reply });
      else
        await client.write("POST", `/repos/${repo}/issues/${number}/comments`, {
          body: `**${update.next.finding.id}** (${update.next.finding.subject})

${update.reply}`
        });
    } catch (error) {
      state.problems.push(`could not post the reply for ${update.next.finding.id}: ${error.message}`);
    }
  }
  /** An updated finding overwrites the root marker, so the full preceding record lives on in the reply. */
  transitionReply(prior, next, entry, headSha) {
    const reason = entry?.reason ?? "";
    const shortSha = reviewBodyChunker.shortSha(headSha);
    if (prior.status === "open" && next.status === "resolved") return `**Resolved** at \`${shortSha}\`: ${reason}`;
    if (prior.status === "open" && next.status === "withdrawn")
      return `**Withdrawn** (${entry?.status === "withdrawn" ? entry.withdrawal_basis.replaceAll("_", " ") : "withdrawn"}): ${reason}`;
    if (JSON.stringify(prior.finding) !== JSON.stringify(next.finding) || JSON.stringify(prior.decision) !== JSON.stringify(next.decision)) {
      const previous = this.codec.render(prior).replace("<!-- code-review:finding ", "<!-- flight-rules-review:previous ");
      return `**Updated** at \`${shortSha}\`: ${reason}

<details>
<summary>Previous version</summary>

${previous}

</details>`;
    }
    if (entry?.status === "still_open" && entry.reply) return entry.reply;
    return null;
  }
};

// src/review/publishing/services/publisher/review-publisher.ts
var GitHubReviewPublisherPropsSchema = external_exports.object({
  client: external_exports.custom((value) => typeof value === "object" && value !== null),
  repo: external_exports.string().describe("The repository as owner/name."),
  log: external_exports.custom((value) => typeof value === "function")
});
var GitHubReviewPublisher = class _GitHubReviewPublisher {
  static blocking = ["CHANGES_NEEDED", "ESCALATE"];
  updater;
  poster;
  constructor(props) {
    const { client, repo, log } = GitHubReviewPublisherPropsSchema.parse(props);
    this.updater = new GitHubRecordUpdater({ client, repo });
    this.poster = new GitHubFindingPoster({ client, repo, log });
  }
  async publish(input) {
    const { snapshot, headSha } = input;
    const target = { number: snapshot.pull.number, headSha, botId: input.botId };
    const state = {
      published: [],
      transitions: [],
      problems: [],
      knownReviews: new Set(snapshot.reviews.map((review) => review.id)),
      knownComments: new Set(snapshot.reviewComments.map((comment) => comment.id))
    };
    await this.updater.apply(input, state);
    const recoveredIds = new Set(input.recovered.map((entry) => entry.record.finding.id));
    const fresh = input.planned.filter((record) => !recoveredIds.has(record.finding.id));
    await this.publishFresh(fresh, input, target, state);
    const resolutions = threadResolver.queuedResolutions(snapshot, input.botId, state.published);
    const missing = fresh.filter((record) => !state.published.some((entry) => entry.record.finding.id === record.finding.id));
    for (const record of missing) state.problems.push(`new finding ${record.finding.id} was not published`);
    return { records: state.published, transitions: state.transitions, problems: state.problems, resolutions };
  }
  activeChangesRequested(reviews, botId) {
    const mine = reviews.filter((review) => review.user?.id === botId && review.state !== "COMMENTED" && review.state !== "PENDING");
    const latest = mine.at(-1);
    return latest?.state === "CHANGES_REQUESTED" ? mine.filter((review) => review.state === "CHANGES_REQUESTED") : [];
  }
  async publishFresh(fresh, input, target, state) {
    const files = findingPlacement.hunkIndex(input.snapshot.files);
    const inline = [];
    const fileLevel = [];
    const body = [];
    for (const record of fresh) {
      const placement = findingPlacement.place(record.finding, files);
      if (placement.kind === "inline") inline.push({ record, placement });
      else if (placement.kind === "file") fileLevel.push({ record, path: placement.path });
      else body.push(record);
    }
    for (const { record, path } of fileLevel) if (await this.poster.postFileLevel(record, path, target, state) === "failed") body.push(record);
    const blocking = _GitHubReviewPublisher.blocking.includes(input.outcome);
    const needsGateReview = blocking && input.requestChanges && this.activeChangesRequested(input.snapshot.reviews, input.botId).length === 0;
    if (inline.length === 0 && body.length === 0 && !needsGateReview) return;
    await this.poster.submitReview(
      {
        target,
        header: this.reviewHeader(fresh.length, blocking, input),
        event: blocking && input.requestChanges ? "REQUEST_CHANGES" : "COMMENT",
        inline,
        body
      },
      state
    );
  }
  reviewHeader(freshCount, blocking, input) {
    return [
      `**flight-rules review** of \`${reviewBodyChunker.shortSha(input.headSha)}\`: ${freshCount} new finding${freshCount === 1 ? "" : "s"}.`,
      blocking ? `This PR has open blocking findings; see the [summary](${input.summaryUrl}) for everything that remains.` : `See the [summary](${input.summaryUrl}).`
    ].join(" ");
  }
};

// src/review/publishing/services/summary/summary-renderer.ts
var SUMMARY_BUDGET = 6e4;
var MarkdownSummaryRenderer = class _MarkdownSummaryRenderer {
  static outcomeAlerts = {
    APPROVED: { kind: "TIP", title: "Approved", fallback: "Nothing blocking is open." },
    CHANGES_NEEDED: { kind: "CAUTION", title: "Changes needed", fallback: "Blocking fixes or questions are open." },
    ESCALATE: { kind: "IMPORTANT", title: "Escalated: a human decision is needed", fallback: "A blocking decision is open." },
    INCOMPLETE: { kind: "WARNING", title: "Incomplete", fallback: "The review did not complete." }
  };
  codec = new JsonReviewCodec();
  stateIndex(input) {
    return {
      v: 1,
      schema_revision: 1,
      sha: input.headSha,
      outcome: input.outcome,
      records: [
        ...input.records.map((entry) => ({ id: entry.record.finding.id, status: entry.record.status, location: entry.location })),
        ...(input.unrecovered ?? []).filter((entry) => !input.records.some((rec) => rec.record.finding.id === entry.id)),
        ...input.informational
      ]
    };
  }
  informationalEntries(previous, added) {
    const seen = new Set(previous.map((entry) => entry.fingerprint));
    const entries = [...previous];
    for (const finding of added) {
      const fingerprint = this.codec.fingerprint(finding);
      if (seen.has(fingerprint)) continue;
      seen.add(fingerprint);
      entries.push({ id: finding.id, status: "informational", fingerprint, finding });
    }
    return entries;
  }
  render(input) {
    const marker = this.markerFor(input, input.informational);
    const parts = this.sectionParts(input);
    const ladder = [
      [parts.sections, parts.optional, parts.progress, parts.risk, parts.notesSection, parts.coverage, parts.notes],
      [parts.sections, parts.optional.slice(0, 2), parts.progress, parts.risk, parts.coverage],
      [parts.sections, parts.optional.slice(0, 2), parts.risk],
      [parts.sections.slice(0, 1), parts.risk],
      []
    ];
    for (const rung of ladder) {
      const body = this.compose(parts.head, rung, marker);
      if (body.length <= SUMMARY_BUDGET) return body;
    }
    const compact = input.informational.map(({ id, status, fingerprint }) => ({ id, status, fingerprint }));
    return this.compose(parts.head, [], this.markerFor(input, compact));
  }
  sectionParts(input) {
    const open = input.records.filter((entry) => entry.record.status === "open");
    const blocking = open.filter((entry) => entry.record.finding.blocking);
    const optional = open.filter((entry) => !entry.record.finding.blocking);
    return {
      head: this.head(input, blocking.length, optional.length),
      sections: this.blockingSections(blocking),
      optional: this.optionalSection(optional),
      progress: this.progressSection(input),
      risk: input.remainingRisk ? ["### Remaining risk", "", input.remainingRisk] : [],
      notes: input.notes.length > 0 ? [this.fold("Reconciliation notes", input.notes.map((note) => `- ${note}`).join("\n"))] : [],
      coverage: this.coverageSection(input),
      notesSection: this.praiseSection(input)
    };
  }
  head(input, blockingCount, optionalCount) {
    const alert = _MarkdownSummaryRenderer.outcomeAlerts[input.outcome];
    const problemList = input.problems.map((problem) => `- ${problem}`).join("\n> ");
    const usageLimit = input.outcome === "INCOMPLETE" ? input.usageLimit : void 0;
    const title = usageLimit === void 0 ? alert.title : usageLimitNotice.title;
    const reason = usageLimit !== void 0 ? [...usageLimitNotice.render(usageLimit, input.runUrl), ...input.problems.length > 0 ? ["", "Also:", problemList] : []].join("\n> ") : input.outcome === "INCOMPLETE" ? `${input.problems.length > 0 ? problemList : alert.fallback}
>
> Re-run the review workflow after fixing the cause. Open findings below still stand.` : input.outcomeReason ?? alert.fallback;
    const head = [
      SUMMARY_MARKER,
      "## flight-rules review",
      "",
      `> [!${alert.kind}]
> **${title}.** ${input.outcome === "INCOMPLETE" ? "\n> " : ""}${reason}`,
      "",
      `Reviewed \`${input.headSha.slice(0, 7)}\` in strict comprehensive mode \xB7 ${blockingCount} blocking \xB7 ${optionalCount} optional${input.model ? ` \xB7 ${input.model}` : ""}${input.runUrl ? ` \xB7 [run](${input.runUrl})` : ""}`
    ];
    if (input.reviewSummary) head.push("", input.reviewSummary);
    return head;
  }
  blockingSections(blocking) {
    const decisions = blocking.filter((entry) => entry.record.finding.type === "decide");
    const fixes = blocking.filter((entry) => entry.record.finding.type === "fix");
    const questions = blocking.filter((entry) => entry.record.finding.type === "clarify");
    const sections = [];
    if (decisions.length > 0)
      sections.push(
        "### Decisions needed",
        "",
        ...decisions.map((entry) => {
          const finding = entry.record.finding;
          return `- ${this.link(entry)} ${finding.subject}: owner **${finding.type === "decide" ? finding.decision_owner : ""}**`;
        })
      );
    if (fixes.length > 0) sections.push(...sections.length > 0 ? [""] : [], "### Required fixes", "", this.table(fixes));
    if (questions.length > 0) sections.push(...sections.length > 0 ? [""] : [], "### Open questions", "", this.table(questions));
    return sections;
  }
  optionalSection(optional) {
    if (optional.length === 0) return [];
    const counts = /* @__PURE__ */ new Map();
    for (const entry of optional) counts.set(entry.record.finding.label, (counts.get(entry.record.finding.label) ?? 0) + 1);
    return [
      "### Optional improvements",
      "",
      [...counts].map(([label, count]) => `${count} ${label}`).join(" \xB7 "),
      "",
      this.fold("Show optional findings", this.table(optional))
    ];
  }
  progressSection(input) {
    if (input.transitions.length === 0) return [];
    return [
      "### Progress since the last pass",
      "",
      ...input.transitions.map(
        (transition) => `- \`${transition.id}\` ${transition.updated && transition.from === transition.to ? "updated" : `${transition.from} \u2192 ${transition.to}`}: ${transition.reason}`
      )
    ];
  }
  coverageSection(input) {
    const coverage = input.coverage;
    if (!coverage) return [];
    return [
      this.fold(
        `Charter coverage: ${coverage.charterCoverage.charters.join(", ")} \xB7 Tier A ${coverage.counts.tierA} \xB7 Tier B ${coverage.counts.tierB} \xB7 holistic ${coverage.counts.holistic}`,
        [
          `Lint: ${coverage.lint.status}. ${coverage.lint.detail}`,
          input.trustedRef ? `Repository rules read from \`${input.trustedRef.slice(0, 12)}\`.` : "",
          "",
          "| Mandate | Charter | State | Files |",
          "| --- | --- | --- | --- |",
          ...coverage.charterCoverage.mandates.map(
            (mandate) => `| ${mandate.id} | ${mandate.charter} | ${mandate.state} | ${mandate.files.length > 0 ? this.escapeCell(mandate.files.join(", ")) : "none"} |`
          )
        ].join("\n")
      )
    ];
  }
  praiseSection(input) {
    const informational = input.informational.filter((entry) => entry.finding !== void 0);
    if (informational.length === 0) return [];
    return [
      this.fold(
        `Notes and praise (${informational.length})`,
        informational.map((entry) => `- **${entry.finding.label}:** ${entry.finding.subject}${entry.finding.path ? ` (\`${entry.finding.path}\`)` : ""}`).join("\n")
      )
    ];
  }
  markerFor(input, entries) {
    return this.codec.state(
      this.stateIndex({ headSha: input.headSha, outcome: input.outcome, records: input.records, informational: entries, unrecovered: input.unrecovered })
    );
  }
  compose(head, parts, marker) {
    return [head.join("\n"), ...parts.filter((part) => part.length > 0).map((part) => part.join("\n")), marker].join("\n\n");
  }
  link(entry) {
    return `[\`${entry.record.finding.id}\`](${entry.url})`;
  }
  line(entry) {
    const finding = entry.record.finding;
    const where = finding.path === "" ? "PR-wide" : `\`${finding.path}${finding.line > 0 ? `:${finding.line}` : ""}\``;
    return `| ${this.link(entry)} | ${finding.label} \xB7 ${finding.severity} | ${this.escapeCell(finding.subject)} | ${where} |`;
  }
  escapeCell(text) {
    return text.replaceAll("|", "\\|").replaceAll("\n", " ");
  }
  table(entries) {
    return ["| Finding | Label | Subject | Where |", "| --- | --- | --- | --- |", ...entries.map((entry) => this.line(entry))].join("\n");
  }
  fold(title, body) {
    return `<details>
<summary>${title}</summary>

${body}

</details>`;
  }
};
var summaryRenderer = new MarkdownSummaryRenderer();

// src/review/result/services/gate/review-gate.ts
var OutcomeReviewGate = class {
  exitCode(outcome, failOn) {
    if (failOn === "never") return 0;
    if (failOn === "incomplete") return outcome === "INCOMPLETE" ? 1 : 0;
    if (outcome !== "APPROVED") {
      console.log(`::error::flight-rules review outcome is ${outcome}`);
      return 1;
    }
    return 0;
  }
};
var reviewGate = new OutcomeReviewGate();

// src/review/result/services/late-findings/late-findings.ts
import { isDeepStrictEqual } from "node:util";
var GateLateFindings = class {
  gate = new LateFindingGate();
  bundles = new FollowUpBundles();
  split(request) {
    const { review, changes, threshold } = request;
    const kept = [];
    const deferred = [];
    for (const finding of review.findings) {
      if (this.gate.classify(finding, { changes, threshold }) === "defer") deferred.push(finding);
      else kept.push(finding);
    }
    if (deferred.length === 0) return { review, deferred };
    return { review: { ...review, findings: kept, outcome: this.claimAfterDeferral(review, kept, deferred) }, deferred };
  }
  merge(existing, deferred) {
    const bundle = this.bundles.merge(existing, deferred.map((finding) => this.bundles.entry(finding)));
    return {
      bundle,
      changed: !isDeepStrictEqual(bundle, existing),
      fingerprints: deferred.map((finding) => this.bundles.fingerprint(finding))
    };
  }
  claimAfterDeferral(review, kept, deferred) {
    const claimsBlocked = review.outcome === "CHANGES_NEEDED" || review.outcome === "ESCALATE";
    if (!claimsBlocked || !deferred.some((finding) => finding.blocking)) return review.outcome;
    const survivingBlockers = kept.filter((finding) => finding.blocking);
    if (survivingBlockers.length === 0) return "APPROVED";
    if (review.outcome === "ESCALATE" && !survivingBlockers.some((finding) => "type" in finding && finding.type === "decide")) return "CHANGES_NEEDED";
    return review.outcome;
  }
};
var lateFindings = new GateLateFindings();

// src/action-steps/services/review-posting/review-poster.ts
var ActionReviewPosterPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null)
});
var ActionReviewPoster = class {
  props;
  constructor(props) {
    this.props = ActionReviewPosterPropsSchema.parse(props);
  }
  async run() {
    try {
      return await this.post(this.props.environment.postInput());
    } catch (error) {
      console.error(`::error::${error.stack ?? String(error)}`);
      return 1;
    }
  }
  /** The lines changed since the last reviewed head, or `undefined` when that head was not trusted; consumed by the late-finding gate. */
  changesSinceReview(gathered) {
    return gathered.changesSinceReview === null ? void 0 : UnifiedDiffChanges.parse(gathered.changesSinceReview);
  }
  async post(input) {
    const repo = input.GITHUB_REPOSITORY;
    const log = (line) => console.log(line);
    const client = new FetchGitHubClient({ token: input.GH_TOKEN, apiUrl: input.GITHUB_API_URL, graphqlUrl: input.GITHUB_GRAPHQL_URL, dryRun: input.DRY_RUN, log });
    const pulls = new GitHubPullSnapshotSource({ client, repo });
    const gathered = new JsonGatherStateFile({ directory: input.OUT_DIR }).read();
    if (gathered.skipReason !== "") {
      log(`No review posted: ${gathered.skipReason}`);
      return 0;
    }
    const problems = [...gathered.recovered.problems];
    if (gathered.incompleteReason !== "") problems.push(gathered.incompleteReason);
    const evaluated = await new TranscriptReviewEvaluator({
      client,
      repo,
      pulls,
      log,
      lateFindings,
      lateFindingThreshold: input.LATE_FINDING_THRESHOLD
    }).evaluate(gathered, input.EXECUTION_FILE, this.changesSinceReview(gathered));
    problems.push(...evaluated.problems);
    if (await this.headMoved(pulls, gathered, log)) return 0;
    const snapshot = await pulls.snapshot(gathered.prNumber);
    const publisher = new GitHubReviewPublisher({ client, repo, log });
    const published = await publisher.publish({
      snapshot,
      headSha: gathered.headSha,
      botId: gathered.botId,
      recovered: gathered.recovered.records,
      planned: evaluated.records,
      priorEntries: evaluated.review?.prior_findings ?? [],
      outcome: evaluated.outcome,
      requestChanges: input.REQUEST_CHANGES,
      summaryUrl: gathered.summaryUrl
    });
    problems.push(...published.problems);
    problems.push(...await this.saveFollowUps({ input, gathered, evaluated, snapshot, client, repo, log }));
    const saver = new GitHubSummarySaver({ client, repo, prNumber: gathered.prNumber, summaryCommentId: gathered.recovered.summaryCommentId });
    const run = { input, gathered, evaluated, published, problems, log, client, pulls, saver };
    const finalOutcome = problems.length > 0 || evaluated.usageLimit !== void 0 ? "INCOMPLETE" : evaluated.outcome;
    let summary = this.renderSummary(run, finalOutcome);
    const stateSaved = await this.saveSummary(run, summary);
    let gated = stateSaved ? finalOutcome : "INCOMPLETE";
    if (stateSaved) await this.resolveThreads(run);
    if (gated === "APPROVED") {
      const gate = new GitHubFinalGateReview({
        client,
        repo,
        prNumber: gathered.prNumber,
        headSha: gathered.headSha,
        botId: gathered.botId,
        approve: input.APPROVE,
        pulls,
        checks: new GitHubHeadChecksSource({ client, repo, runId: input.GITHUB_RUN_ID }),
        publisher,
        log
      });
      problems.push(...await gate.submit(snapshot.reviews));
      if (problems.length > 0) {
        gated = "INCOMPLETE";
        summary = await this.downgradeSavedSummary(run);
      }
    }
    this.report(run, gated, summary);
    return reviewGate.exitCode(gated, input.FAIL_ON);
  }
  /**
   * Per-PR serialization is the caller's concurrency group; this still refuses to write against a head that moved
   * after the review started, so a stale pass never overwrites the state of a newer one.
   */
  async headMoved(pulls, gathered, log) {
    const current = await pulls.pull(gathered.prNumber);
    if (current.head.sha === gathered.headSha) return false;
    log(`::notice::PR head moved from ${gathered.headSha.slice(0, 7)} to ${current.head.sha.slice(0, 7)}; discarding this stale pass`);
    return true;
  }
  /** Merges the deferred findings into the follow-up comment, writing only when the merged bundle differs; problems are returned, not thrown. */
  async saveFollowUps(run) {
    const { input, gathered, evaluated, snapshot, log } = run;
    if (evaluated.deferred.length === 0) return [];
    const comment = new GitHubFollowUpComment({ client: run.client, repo: run.repo, botId: gathered.botId });
    const existing = comment.read(snapshot);
    if (existing.unreadable) return existing.problems;
    const merge = lateFindings.merge(existing.bundle, evaluated.deferred);
    if (!merge.changed) return [];
    if (input.DRY_RUN) {
      log(`::notice::dry run: would write the follow-up comment with ${evaluated.deferred.length} deferred finding(s): ${merge.fingerprints.join(", ")}`);
      return [];
    }
    const saved = await comment.save(gathered.prNumber, existing.commentId, merge.bundle);
    return saved.saved ? [] : [saved.problem];
  }
  async saveSummary(run, body) {
    const result = await run.saver.save(body);
    if (!result.saved) run.problems.push(result.problem);
    return result.saved;
  }
  async resolveThreads(run) {
    const unresolved = await threadResolver.resolveThreads(run.client, run.published.resolutions);
    for (const problem of unresolved) run.log(`::warning::${problem}`);
  }
  /** The saved state must not claim APPROVED when the gate review did not land, so the summary is rewritten as INCOMPLETE. */
  async downgradeSavedSummary(run) {
    const summary = this.renderSummary(run, "INCOMPLETE");
    await this.saveSummary(run, summary);
    return summary;
  }
  renderSummary(run, outcome) {
    const { input, gathered, evaluated, published } = run;
    const { review } = evaluated;
    const coverage = FlightRulesExtensionSchema.safeParse(review?.extensions?.flight_rules);
    const runUrl = input.GITHUB_RUN_ID ? `${input.GITHUB_SERVER_URL}/${input.GITHUB_REPOSITORY}/actions/runs/${input.GITHUB_RUN_ID}` : void 0;
    return summaryRenderer.render({
      outcome,
      headSha: gathered.headSha,
      reviewSummary: review?.summary,
      outcomeReason: review?.outcome_reason,
      remainingRisk: review?.remaining_risk,
      problems: run.problems,
      notes: gathered.recovered.notes,
      records: published.records,
      informational: summaryRenderer.informationalEntries(gathered.recovered.informational, evaluated.added),
      unrecovered: gathered.recovered.unrecovered,
      transitions: published.transitions,
      coverage: coverage.success ? coverage.data : void 0,
      trustedRef: gathered.trustedRef || void 0,
      runUrl,
      model: input.MODEL || void 0,
      usageLimit: evaluated.usageLimit
    });
  }
  report(run, outcome, summary) {
    const { input, problems, log } = run;
    if (input.GITHUB_STEP_SUMMARY) appendFileSync(input.GITHUB_STEP_SUMMARY, `${summary.replace(/<!-- code-review:state [\s\S]*? -->/, "")}
`);
    for (const problem of problems) log(`::warning::${problem}`);
    log(`Outcome: ${outcome}`);
    if (input.GITHUB_OUTPUT) new GitHubStepOutput({ file: input.GITHUB_OUTPUT }).setLine("outcome", outcome);
  }
};

// src/post.ts
process.exit(await new ActionReviewPoster({ environment: new ProcessActionEnvironment() }).run());
