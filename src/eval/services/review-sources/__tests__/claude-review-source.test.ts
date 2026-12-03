import { describe, expect, it } from "vitest";
import { evalCaseFixtures } from "#src/eval/__tests__/fixtures/eval-case-fixtures.js";
import type { ReviewerSession, ReviewerSessionRequest, ReviewerSessionRun } from "#src/eval/services/claude-session/claude-cli-session.js";
import { ClaudeReviewSource } from "#src/eval/services/review-sources/claude-review-source.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { TranscriptFiles } from "#src/review/result/services/transcript/__tests__/fixtures/transcript-files.js";

describe("ClaudeReviewSource", () => {
  const files = new TranscriptFiles();
  const gathered = evalCaseFixtures.gathered({ tierA: ["M-1"], charters: ["coding-charter"] });
  const result = (extra: Record<string, unknown>) => ({ type: "result", subtype: "success", total_cost_usd: 0.75, duration_ms: 12_000, num_turns: 9, ...extra });

  const sourceFor = (transcript: unknown, timedOut = false) => {
    const requests: ReviewerSessionRequest[] = [];
    const session: ReviewerSession = {
      run: async (request): Promise<ReviewerSessionRun> => {
        requests.push(request);
        return { executionFile: files.write(transcript), timedOut };
      },
    };
    return { requests, source: new ClaudeReviewSource({ session }) };
  };

  it("hands the session the gathered prompt, schema and context directory", async () => {
    const { source, requests } = sourceFor([result({ structured_output: reviewFixtures.review([], "APPROVED") })]);

    await source.obtain(evalCaseFixtures.request({ gathered }));

    expect(requests).toEqual([
      { caseId: "case-a", run: 0, workspace: "/work/case-a", contextDir: "/out/case-a/0/context", prompt: "Review it.", schema: { type: "object" } },
    ]);
  });

  it("returns a validated review with the cost, duration and turns the session reported", async () => {
    const review = reviewFixtures.review([reviewFixtures.newFinding()], "CHANGES_NEEDED");
    const { source } = sourceFor([result({ structured_output: review })]);

    expect(await source.obtain(evalCaseFixtures.request({ gathered }))).toEqual({ valid: true, review, costUsd: 0.75, durationMs: 12_000 });
  });

  it("makes a run with no structured output invalid", async () => {
    const { source } = sourceFor([result({})]);

    expect(await source.obtain(evalCaseFixtures.request({ gathered }))).toEqual({ valid: false, problems: ["the reviewer returned no structured review"], costUsd: 0.75 });
  });

  it("makes a usage-limited run invalid and carries the limit", async () => {
    const { source } = sourceFor([
      { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1_764_486_000, rateLimitType: "five_hour" } },
      result({ is_error: true, result: "You've hit your limit" }),
    ]);

    const attempt = await source.obtain(evalCaseFixtures.request({ gathered }));

    expect(attempt).toMatchObject({ valid: false, usageLimit: { limitType: "five_hour" } });
  });

  it("makes an output that does not parse as a review invalid", async () => {
    const { source } = sourceFor([result({ structured_output: { nonsense: true } })]);

    const attempt = await source.obtain(evalCaseFixtures.request({ gathered }));

    expect(attempt.valid).toBe(false);
    expect(attempt).toMatchObject({ problems: [expect.stringContaining("the review result was rejected")] });
  });

  it("makes a strict-mode problem invalid instead of scoring the review", async () => {
    const { source } = sourceFor([result({ structured_output: reviewFixtures.review([], "APPROVED") })]);

    const attempt = await source.obtain(evalCaseFixtures.request({ gathered: evalCaseFixtures.gathered({ tierA: ["M-1", "M-9"], charters: ["coding-charter"] }) }));

    expect(attempt).toEqual({ valid: false, problems: ["Tier A coverage omits M-9"], costUsd: 0.75 });
  });

  it("makes a review that omits a changed file invalid when file coverage is required", async () => {
    const { source } = sourceFor([result({ structured_output: reviewFixtures.review([], "APPROVED") })]);
    const required = evalCaseFixtures.gathered({ tierA: ["M-1"], charters: ["coding-charter"], requireFileCoverage: true, changedPaths: ["src/a.ts"] });

    const attempt = await source.obtain(evalCaseFixtures.request({ gathered: required }));

    expect(attempt).toEqual({ valid: false, problems: ["file coverage omits src/a.ts"], costUsd: 0.75 });
  });

  it("does not check file coverage when it is not required", async () => {
    const { source } = sourceFor([result({ structured_output: reviewFixtures.review([], "APPROVED") })]);
    const optional = evalCaseFixtures.gathered({ tierA: ["M-1"], charters: ["coding-charter"], changedPaths: ["src/a.ts"] });

    expect((await source.obtain(evalCaseFixtures.request({ gathered: optional }))).valid).toBe(true);
  });

  it("names the wall-clock limit when the session was interrupted before it finished", async () => {
    const { source } = sourceFor([{ type: "system" }], true);

    expect(await source.obtain(evalCaseFixtures.request({ gathered }))).toEqual({ valid: false, problems: ["the review session outlived its wall-clock limit"] });
  });
});
