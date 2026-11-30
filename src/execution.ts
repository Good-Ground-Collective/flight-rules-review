import { existsSync, readFileSync } from "node:fs";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";
import { usageLimitDetector } from "#src/review/result/services/usage-limit/usage-limit-detector.js";

export type ExecutionResult =
  | { ok: true; output: unknown }
  | { ok: false; reason: string; usageLimit?: UsageLimit };

/** Reads the structured output from Claude Code's execution transcript (a JSON array of messages). */
export function readStructuredOutput(file: string): ExecutionResult {
  if (file === "" || !existsSync(file)) return { ok: false, reason: "the reviewer produced no execution transcript" };
  let messages: unknown;
  try {
    messages = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return { ok: false, reason: "the reviewer transcript is not valid JSON" };
  }
  if (!Array.isArray(messages)) return { ok: false, reason: "the reviewer transcript is not a message list" };
  const failed = (reason: string): ExecutionResult => {
    const usageLimit = usageLimitDetector.detect(messages as unknown[]);
    return usageLimit === undefined ? { ok: false, reason } : { ok: false, reason, usageLimit };
  };
  const result = [...messages].reverse().find(
    (message): message is { type: "result"; subtype?: string; is_error?: boolean; result?: unknown; structured_output?: unknown } =>
      typeof message === "object" && message !== null && (message as { type?: unknown }).type === "result",
  );
  if (result === undefined) return failed("the reviewer did not finish (no result message)");
  if (result.subtype && result.subtype !== "success") return failed(`the reviewer ended with ${result.subtype}`);
  if (result.is_error) {
    const detail = typeof result.result === "string" ? result.result.replace(/\s+/g, " ").trim().slice(0, 200) : "";
    return failed(`the reviewer session ended with an error${detail === "" ? "" : `: ${detail}`}`);
  }
  if (result.structured_output === undefined || result.structured_output === null)
    return failed("the reviewer returned no structured review");
  return { ok: true, output: result.structured_output };
}
