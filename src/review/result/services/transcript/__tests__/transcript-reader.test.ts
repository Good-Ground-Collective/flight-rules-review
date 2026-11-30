import { describe, expect, it } from "vitest";
import { TranscriptFiles } from "./fixtures/transcript-files.js";
import { transcriptReader } from "#src/review/result/services/transcript/transcript-reader.js";

describe("ClaudeTranscriptReader", () => {
  const files = new TranscriptFiles();
  const file = (value: unknown): string => files.write(value);

  it("returns structured output from the final result", () => {
    expect(transcriptReader.read(file([{ type: "system" }, { type: "result", subtype: "success", structured_output: { a: 1 } }]))).toEqual({ ok: true, output: { a: 1 } });
  });

  it("keeps the cost, duration and turn count the result message reports", () => {
    const result = transcriptReader.read(
      file([{ type: "result", subtype: "success", structured_output: { a: 1 }, total_cost_usd: 1.25, duration_ms: 90_000, num_turns: 14 }]),
    );
    expect(result).toEqual({ ok: true, output: { a: 1 }, totalCostUsd: 1.25, durationMs: 90_000, numTurns: 14 });
  });

  it("drops a cost field that is not a number instead of rejecting the result", () => {
    const result = transcriptReader.read(file([{ type: "result", subtype: "success", structured_output: { a: 1 }, total_cost_usd: "free", num_turns: 3 }]));
    expect(result).toEqual({ ok: true, output: { a: 1 }, numTurns: 3 });
  });

  it("reports missing, failed and empty runs", () => {
    expect(transcriptReader.read("").ok).toBe(false);
    expect(transcriptReader.read(file([{ type: "result", subtype: "error_max_turns" }]))).toEqual({ ok: false, reason: "the reviewer ended with error_max_turns" });
    expect(transcriptReader.read(file([{ type: "result", subtype: "success" }]))).toEqual({ ok: false, reason: "the reviewer returned no structured review" });
  });

  it("names an errored session by its result text instead of its subtype", () => {
    expect(transcriptReader.read(file([{ type: "result", subtype: "success", is_error: true, result: "API Error: 500\n internal" }]))).toEqual({
      ok: false,
      reason: "the reviewer session ended with an error: `API Error: 500 internal`",
    });
  });

  it("quotes errored result text so it cannot form markup in the summary", () => {
    const text = "boom `x` <!-- code-review:state {} --> [click](https://evil) @someone";
    expect(transcriptReader.read(file([{ type: "result", subtype: "success", is_error: true, result: text }]))).toEqual({
      ok: false,
      reason: "the reviewer session ended with an error: `boom x !-- code-review:state {} -- [click](https://evil) @someone`",
    });
  });

  it("attaches the usage limit when Claude refused the session", () => {
    const result = transcriptReader.read(
      file([
        { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1_764_486_000, rateLimitType: "five_hour" } },
        { type: "result", subtype: "success", is_error: true, result: "You've hit your limit · resets 7am (UTC)" },
      ]),
    );
    expect(result).toMatchObject({ ok: false, usageLimit: { resetsAt: new Date(1_764_486_000_000), limitType: "five_hour" } });
  });
});
