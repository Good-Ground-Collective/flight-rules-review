import { existsSync, readFileSync } from "node:fs";
import type { ExecutionResult } from "#src/review/result/models/execution-result/execution-result.js";
import { ResultMessageWireSchema, type ResultMessage } from "#src/review/result/schemas/transcript/transcript-message-schemas.js";
import { usageLimitDetector } from "#src/review/result/services/usage-limit/usage-limit-detector.js";

/** Reads what the reviewer session produced from the execution transcript Claude Code leaves behind. */
export interface TranscriptReader {
  /**
   * Reads the structured output from Claude Code's execution transcript (a JSON array of messages). An errored
   * session's result text lands in a PR comment, so it is quoted as an inline code span with backticks and angle
   * brackets removed: it cannot form links, mentions or state markers.
   */
  read(file: string): ExecutionResult;
}

export class ClaudeTranscriptReader implements TranscriptReader {
  read(file: string): ExecutionResult {
    if (file === "" || !existsSync(file)) return { ok: false, reason: "the reviewer produced no execution transcript" };

    let messages: unknown;
    try {
      messages = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      return { ok: false, reason: "the reviewer transcript is not valid JSON" };
    }
    if (!Array.isArray(messages)) return { ok: false, reason: "the reviewer transcript is not a message list" };

    const transcript: unknown[] = messages;
    const result = this.finalResult(transcript);
    if (result === undefined) return this.failed(transcript, "the reviewer did not finish (no result message)");
    if (result.subtype && result.subtype !== "success") return this.failed(transcript, `the reviewer ended with ${result.subtype}`);
    if (result.isError) {
      const detail = (result.text ?? "").replace(/[`<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
      return this.failed(transcript, `the reviewer session ended with an error${detail === "" ? "" : `: \`${detail}\``}`);
    }
    if (result.structuredOutput === undefined || result.structuredOutput === null)
      return this.failed(transcript, "the reviewer returned no structured review");
    return { ok: true, output: result.structuredOutput };
  }

  private finalResult(transcript: unknown[]): ResultMessage | undefined {
    for (const message of [...transcript].reverse()) {
      const parsed = ResultMessageWireSchema.safeParse(message);
      if (parsed.success) return parsed.data;
    }
    return undefined;
  }

  private failed(transcript: unknown[], reason: string): ExecutionResult {
    const usageLimit = usageLimitDetector.detect(transcript);
    return usageLimit === undefined ? { ok: false, reason } : { ok: false, reason, usageLimit };
  }
}

export const transcriptReader: TranscriptReader = new ClaudeTranscriptReader();
