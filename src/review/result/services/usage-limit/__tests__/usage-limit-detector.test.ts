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

  it("ignores a limit the session recovered from before failing for another reason", () => {
    const recovered = [
      { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: transcripts.resetsAtSeconds } },
      { type: "assistant", error: "rate_limit" },
      { type: "rate_limit_event", rate_limit_info: { status: "allowed" } },
      { type: "assistant", message: { content: [] } },
      transcripts.result("API Error: 500"),
    ];
    expect(usageLimitDetector.detect(recovered)).toBeUndefined();
  });

  it("recognises the session-limit wording and the result errors list", () => {
    expect(usageLimitDetector.detect(transcripts.textOnly("You've hit your session limit · resets 3pm (UTC)"))?.resetText).toBe("3pm (UTC)");
    expect(usageLimitDetector.detect([{ type: "result", subtype: "error_during_execution", is_error: true, errors: ["You've hit your limit"] }])).toEqual({
      resetsAt: undefined,
      resetText: undefined,
      limitType: undefined,
    });
  });

  it("drops malformed reset timestamps instead of throwing", () => {
    const huge = [{ type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1e300, rateLimitType: "five_hour" } }, transcripts.result(undefined)];
    expect(usageLimitDetector.detect(huge)).toEqual({ resetsAt: undefined, resetText: undefined, limitType: "five_hour" });
    expect(usageLimitDetector.detect(transcripts.textOnly("Claude AI usage limit reached|0000000000"))?.resetsAt).toBeUndefined();
  });

  it("keeps only plain time characters from the reset wording", () => {
    expect(usageLimitDetector.detect(transcripts.textOnly("You've hit your limit · resets 7am <!-- x --> [y](z)"))?.resetText).toBe("7am");
  });

  it("returns undefined for other failures", () => {
    expect(usageLimitDetector.detect([{ type: "assistant", error: "server_error" }, transcripts.result("API Error: 500")])).toBeUndefined();
    expect(usageLimitDetector.detect([])).toBeUndefined();
  });
});
