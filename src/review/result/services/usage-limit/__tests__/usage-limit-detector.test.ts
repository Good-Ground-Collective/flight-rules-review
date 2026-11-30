import { describe, expect, it } from "vitest";
import { LimitedTranscripts } from "./fixtures/limited-transcripts.js";
import { usageLimitDetector } from "#src/review/result/services/usage-limit/usage-limit-detector.js";

describe("ClaudeUsageLimitDetector", () => {
  const transcripts = new LimitedTranscripts();

  it("takes the reset time and limit type from a rejected rate-limit event", () => {
    expect(usageLimitDetector.detect(transcripts.withEvent("seven_day_opus"))).toEqual({
      resetsAt: new Date(transcripts.resetsAtSeconds * 1000),
      resetText: undefined,
      limitType: "seven_day_opus",
    });
  });

  it("ignores allowed and warning events", () => {
    const messages = [
      { type: "rate_limit_event", rate_limit_info: { status: "allowed_warning", resetsAt: transcripts.resetsAtSeconds } },
      transcripts.result("some other failure"),
    ];
    expect(usageLimitDetector.detect(messages)).toBeUndefined();
  });

  it("falls back to the CLI wording for the reset time", () => {
    expect(usageLimitDetector.detect(transcripts.textOnly())).toEqual({ resetsAt: undefined, resetText: "7am (UTC)", limitType: undefined });
  });

  it("reads the legacy pipe-delimited reset timestamp", () => {
    expect(usageLimitDetector.detect(transcripts.textOnly(`Claude AI usage limit reached|${transcripts.resetsAtSeconds}`))?.resetsAt).toEqual(
      new Date(transcripts.resetsAtSeconds * 1000),
    );
  });

  it("detects an assistant rate_limit error without a reset time", () => {
    expect(usageLimitDetector.detect([{ type: "assistant", error: "rate_limit" }, transcripts.result(undefined)])).toEqual({
      resetsAt: undefined,
      resetText: undefined,
      limitType: undefined,
    });
  });

  it("returns undefined for other failures", () => {
    expect(usageLimitDetector.detect([{ type: "assistant", error: "server_error" }, transcripts.result("API Error: 500")])).toBeUndefined();
    expect(usageLimitDetector.detect([])).toBeUndefined();
  });
});
