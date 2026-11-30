import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";
import {
  AssistantMessageWireSchema,
  EpochSchema,
  RateLimitEventWireSchema,
  ResultMessageWireSchema,
} from "#src/review/result/schemas/transcript/transcript-message-schemas.js";

/** Recognises a reviewer session that Claude refused because the subscription's usage limit was reached. */
export interface UsageLimitDetector {
  /** Returns the limit when the transcript of a failed session ends in a usage-limit rejection, otherwise undefined. */
  detect(messages: unknown[]): UsageLimit | undefined;
}

/**
 * Reads the SDK messages claude-code-action records in its execution file. Only the session's final state counts:
 * the latest `rate_limit_event` must be `rejected`, or the latest assistant message must carry a `rate_limit` error,
 * or the final result must use the CLI's limit wording. An earlier limit the session recovered from is ignored.
 */
export class ClaudeUsageLimitDetector implements UsageLimitDetector {
  private static readonly limitWording = /hit your (?:\w+ )?limit|usage limit reached/i;
  private static readonly legacyEpoch = /usage limit reached\|(\d{9,13})/i;
  /** Reset wording is echoed into a PR comment, so only plain time characters are kept. */
  private static readonly resetWording = /\bresets\s+(?:at\s+)?([\w :.,()+/-]{1,40})/i;

  detect(messages: unknown[]): UsageLimit | undefined {
    const event = this.latest(messages, (message) => RateLimitEventWireSchema.safeParse(message));
    const assistant = this.latest(messages, (message) => AssistantMessageWireSchema.safeParse(message));
    const result = this.latest(messages, (message) => ResultMessageWireSchema.safeParse(message));
    const resultText = [result?.text ?? "", ...(result?.errors ?? [])].join("\n");

    const rejected = event?.status === "rejected" ? event : undefined;
    const assistantLimited = assistant?.error === "rate_limit";
    const textLimited = ClaudeUsageLimitDetector.limitWording.test(resultText);
    if (rejected === undefined && !assistantLimited && !textLimited) return undefined;

    const legacy = resultText.match(ClaudeUsageLimitDetector.legacyEpoch)?.[1];
    const legacyDate = legacy === undefined ? undefined : EpochSchema.safeParse(Number(legacy));
    const resetsAt = rejected?.resetsAt ?? (legacyDate?.success ? legacyDate.data : undefined);
    const resetText = resetsAt === undefined ? resultText.match(ClaudeUsageLimitDetector.resetWording)?.[1]?.trim() : undefined;
    return { resetsAt, resetText: resetText || undefined, limitType: rejected?.limitType };
  }

  private latest<T>(messages: unknown[], parse: (message: unknown) => { success: boolean; data?: T }): T | undefined {
    for (const message of [...messages].reverse()) {
      const parsed = parse(message);
      if (parsed.success) return parsed.data;
    }
    return undefined;
  }
}

export const usageLimitDetector: UsageLimitDetector = new ClaudeUsageLimitDetector();
