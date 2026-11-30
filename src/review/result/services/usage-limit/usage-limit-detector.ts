import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";
import {
  AssistantErrorWireSchema,
  EpochSchema,
  RateLimitEventWireSchema,
  ResultMessageWireSchema,
} from "#src/review/result/schemas/transcript/transcript-message-schemas.js";

/** Recognises a reviewer session that Claude refused because the subscription's usage limit was reached. */
export interface UsageLimitDetector {
  /** Returns the limit when the transcript of a failed session shows a usage-limit rejection, otherwise undefined. */
  detect(messages: unknown[]): UsageLimit | undefined;
}

/**
 * Reads the SDK messages claude-code-action records in its execution file. A rejected `rate_limit_event` is the
 * primary signal and carries the reset timestamp; an assistant `rate_limit` error or the CLI's limit wording in the
 * result text are fallbacks for transcripts without the event.
 */
export class ClaudeUsageLimitDetector implements UsageLimitDetector {
  private static readonly limitWording = /hit your (?:usage )?limit|usage limit reached/i;
  private static readonly legacyEpoch = /usage limit reached\|(\d{9,13})/i;
  private static readonly resetWording = /\bresets\s+(?:at\s+)?([^\n·|]{1,60})/i;

  detect(messages: unknown[]): UsageLimit | undefined {
    const rejected = messages
      .map((message) => RateLimitEventWireSchema.safeParse(message))
      .flatMap((parsed) => (parsed.success && parsed.data.status === "rejected" ? [parsed.data] : []))
      .at(-1);
    const assistantLimited = messages.some((message) => {
      const parsed = AssistantErrorWireSchema.safeParse(message);
      return parsed.success && parsed.data.error === "rate_limit";
    });
    const resultText = this.resultText(messages);
    const textLimited = resultText !== undefined && ClaudeUsageLimitDetector.limitWording.test(resultText);
    if (rejected === undefined && !assistantLimited && !textLimited) return undefined;

    const legacy = resultText?.match(ClaudeUsageLimitDetector.legacyEpoch)?.[1];
    const resetsAt = rejected?.resetsAt ?? (legacy === undefined ? undefined : EpochSchema.parse(Number(legacy)));
    const resetText = resetsAt === undefined ? resultText?.match(ClaudeUsageLimitDetector.resetWording)?.[1]?.trim() : undefined;
    return { resetsAt, resetText: resetText || undefined, limitType: rejected?.limitType };
  }

  private resultText(messages: unknown[]): string | undefined {
    for (const message of [...messages].reverse()) {
      const parsed = ResultMessageWireSchema.safeParse(message);
      if (parsed.success) return parsed.data.text;
    }
    return undefined;
  }
}

export const usageLimitDetector: UsageLimitDetector = new ClaudeUsageLimitDetector();
