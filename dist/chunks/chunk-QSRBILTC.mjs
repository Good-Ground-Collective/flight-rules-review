import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);
import {
  external_exports,
  reviewContract,
  strictMode
} from "./chunk-3UVWNG6J.mjs";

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
  structured_output: external_exports.unknown().optional(),
  total_cost_usd: external_exports.number().nonnegative().optional().catch(void 0),
  duration_ms: external_exports.number().nonnegative().optional().catch(void 0),
  num_turns: external_exports.number().int().nonnegative().optional().catch(void 0)
}).transform((message) => ({
  subtype: message.subtype,
  isError: message.is_error ?? false,
  text: message.result,
  errors: message.errors ?? [],
  structuredOutput: message.structured_output,
  totalCostUsd: message.total_cost_usd,
  durationMs: message.duration_ms,
  numTurns: message.num_turns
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
import { existsSync, readFileSync } from "node:fs";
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
    if (result.subtype && result.subtype !== "success") return this.failed(transcript, `the reviewer ended with ${result.subtype}`, result);
    if (result.isError) {
      const detail = (result.text ?? "").replace(/[`<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
      return this.failed(transcript, `the reviewer session ended with an error${detail === "" ? "" : `: \`${detail}\``}`, result);
    }
    if (result.structuredOutput === void 0 || result.structuredOutput === null)
      return this.failed(transcript, "the reviewer returned no structured review", result);
    return { ok: true, output: result.structuredOutput, totalCostUsd: result.totalCostUsd, durationMs: result.durationMs, numTurns: result.numTurns };
  }
  finalResult(transcript) {
    for (const message of [...transcript].reverse()) {
      const parsed = ResultMessageWireSchema.safeParse(message);
      if (parsed.success) return parsed.data;
    }
    return void 0;
  }
  failed(transcript, reason, result) {
    const usageLimit = usageLimitDetector.detect(transcript);
    const failure = { ok: false, reason, totalCostUsd: result?.totalCostUsd };
    return usageLimit === void 0 ? failure : { ...failure, usageLimit };
  }
};
var transcriptReader = new ClaudeTranscriptReader();

// src/review/result/services/validation/review-validator.ts
var ReviewValidationRequestSchema = external_exports.object({
  output: external_exports.unknown().describe("The reviewer's structured output, not yet parsed."),
  openFindingIds: external_exports.array(external_exports.string()).describe("IDs of the earlier findings the reviewer may still answer."),
  tierA: external_exports.array(external_exports.string()),
  charters: external_exports.array(external_exports.string()),
  requireFileCoverage: external_exports.boolean().describe("When set, a changed file the review leaves out of `coverage.files`, or lists twice, is a problem."),
  changedPaths: external_exports.array(external_exports.string()).describe("The files the change leaves at its head; only read when `requireFileCoverage` is set.")
});
var StrictReviewValidator = class {
  validate(request) {
    const { output, openFindingIds, tierA, charters, requireFileCoverage, changedPaths } = ReviewValidationRequestSchema.parse(request);
    const candidate = reviewContract.parse(output);
    const open = new Set(openFindingIds);
    const problems = [];
    for (const entry of candidate.prior_findings.filter((prior) => !open.has(prior.id)))
      problems.push(`the reviewer returned an entry for unknown or closed finding ${entry.id}`);
    const review = { ...candidate, prior_findings: candidate.prior_findings.filter((entry) => open.has(entry.id)) };
    problems.push(...strictMode.problems({ review, tierA, charters }));
    if (requireFileCoverage) problems.push(...strictMode.fileCoverageProblems({ review, changedPaths }));
    return { review, problems };
  }
};
var reviewValidator = new StrictReviewValidator();

export {
  usageLimitDetector,
  transcriptReader,
  reviewValidator
};
