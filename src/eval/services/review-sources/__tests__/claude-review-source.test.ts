import { describe, expect, it, vi } from "vitest";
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
      { caseId: "case-a", run: 0, passId: "primary", model: "claude-opus-5-5", maxTurns: 100, workspace: "/work/case-a", contextDir: "/out/case-a/0/context", prompt: "Review it.", schema: { type: "object" } },
    ]);
  });

  describe("with lens passes", () => {
    const lensed = evalCaseFixtures.gathered({ tierA: ["M-1"], charters: ["coding-charter"], passes: evalCaseFixtures.passes(["correctness", "design"]) });
    const sourceForPasses = (transcripts: unknown[][]) => {
      const requests: ReviewerSessionRequest[] = [];
      const session: ReviewerSession = {
        run: async (request): Promise<ReviewerSessionRun> => {
          requests.push(request);
          return { executionFile: files.write(transcripts[requests.length - 1]), timedOut: false };
        },
      };
      return { requests, source: new ClaudeReviewSource({ session }) };
    };

    it("runs each planned pass in order with that pass's prompt, model and turn budget", async () => {
      const review = reviewFixtures.review([], "APPROVED");
      const { source, requests } = sourceForPasses([[result({ structured_output: review })], [result({ structured_output: review })], [result({ structured_output: review })]]);

      await source.obtain(evalCaseFixtures.request({ gathered: lensed }));

      expect(requests.map(({ passId, model, maxTurns, prompt }) => ({ passId, model, maxTurns, prompt }))).toEqual([
        { passId: "primary", model: "claude-opus-5-5", maxTurns: 100, prompt: "Review it." },
        { passId: "lens-1", model: "claude-lens", maxTurns: 40, prompt: "Review it as correctness." },
        { passId: "lens-2", model: "claude-lens", maxTurns: 40, prompt: "Review it as design." },
      ]);
    });

    it("merges the lens reviews into the one review it scores and sums the cost and duration of every pass", async () => {
      const own = reviewFixtures.newFinding({ severity: "minor", blocking: false, path: "src/own.ts", line: 2, subject: "Name the retry limit" });
      const found = reviewFixtures.newFinding({ severity: "major", blocking: true, path: "src/found.ts", line: 8, subject: "Check the tenant before the query" });
      const { source } = sourceForPasses([
        [result({ structured_output: reviewFixtures.review([own], "APPROVED"), total_cost_usd: 1, duration_ms: 1000 })],
        [result({ structured_output: reviewFixtures.review([found], "CHANGES_NEEDED"), total_cost_usd: 0.5, duration_ms: 2000 })],
        [result({ structured_output: reviewFixtures.review([], "APPROVED"), total_cost_usd: 0.25, duration_ms: 3000 })],
      ]);

      const attempt = await source.obtain(evalCaseFixtures.request({ gathered: lensed }));

      expect(attempt).toMatchObject({ valid: true, costUsd: 1.75, durationMs: 6000 });
      expect(attempt.valid && attempt.review.findings.map((finding) => finding.path)).toEqual(["src/own.ts", "src/found.ts"]);
      expect(attempt.valid && attempt.review.outcome).toBe("CHANGES_NEEDED");
    });

    it("makes the run invalid, keeping the cost spent, when a lens ended without a review", async () => {
      const review = reviewFixtures.review([], "APPROVED");
      const { source } = sourceForPasses([
        [result({ structured_output: review, total_cost_usd: 1 })],
        [result({ subtype: "error_max_turns", is_error: true, total_cost_usd: 0.5 })],
        [result({ structured_output: review, total_cost_usd: 0.25 })],
      ]);

      const attempt = await source.obtain(evalCaseFixtures.request({ gathered: lensed }));

      expect(attempt).toEqual({ valid: false, problems: ["lens-1 (correctness): the reviewer ended with error_max_turns"], costUsd: 1.75 });
    });

    it("skips the lens sessions when the primary pass ended without a review, as the workflow does", async () => {
      const { source, requests } = sourceForPasses([[result({ subtype: "error_max_turns", is_error: true, total_cost_usd: 1 })]]);

      const attempt = await source.obtain(evalCaseFixtures.request({ gathered: lensed }));

      expect(requests.map((request) => request.passId)).toEqual(["primary"]);
      expect(attempt).toEqual({ valid: false, problems: ["the reviewer ended with error_max_turns"], costUsd: 1 });
    });

    it("skips the lens sessions when the primary session timed out", async () => {
      const requests: ReviewerSessionRequest[] = [];
      const session: ReviewerSession = {
        run: async (request): Promise<ReviewerSessionRun> => {
          requests.push(request);
          return { executionFile: files.write([result({ structured_output: reviewFixtures.review([], "APPROVED") })]), timedOut: true };
        },
      };

      const attempt = await new ClaudeReviewSource({ session }).obtain(evalCaseFixtures.request({ gathered: lensed }));

      expect(requests).toHaveLength(1);
      expect(attempt).toMatchObject({ valid: false, problems: ["the review session outlived its wall-clock limit"] });
    });

    it("names the lens pass whose session outlived the wall-clock limit", async () => {
      const review = reviewFixtures.review([], "APPROVED");
      const session: ReviewerSession = {
        run: async (request): Promise<ReviewerSessionRun> => ({
          executionFile: files.write([result({ structured_output: review })]),
          timedOut: request.passId === "lens-2",
        }),
      };

      const attempt = await new ClaudeReviewSource({ session }).obtain(evalCaseFixtures.request({ gathered: lensed }));

      expect(attempt).toMatchObject({ valid: false, problems: ["lens-2 (design) outlived its wall-clock limit"] });
    });

    it("names the timed-out lens and still carries the usage limit another lens hit", async () => {
      const review = reviewFixtures.review([], "APPROVED");
      const limited = [
        { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1_764_486_000, rateLimitType: "five_hour" } },
        result({ is_error: true, result: "You've hit your limit" }),
      ];
      const session: ReviewerSession = {
        run: async (request): Promise<ReviewerSessionRun> => ({
          executionFile: files.write(request.passId === "lens-1" ? limited : [result({ structured_output: review })]),
          timedOut: request.passId === "lens-2",
        }),
      };

      const attempt = await new ClaudeReviewSource({ session }).obtain(evalCaseFixtures.request({ gathered: lensed }));

      expect(attempt).toMatchObject({ valid: false, problems: ["lens-2 (design) outlived its wall-clock limit"], usageLimit: { limitType: "five_hour" } });
    });

    it("carries a lens's usage limit so the run stops, and says which pass hit it", async () => {
      const review = reviewFixtures.review([], "APPROVED");
      const limited = [
        { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1_764_486_000, rateLimitType: "five_hour" } },
        result({ is_error: true, result: "You've hit your limit" }),
      ];
      const { source } = sourceForPasses([[result({ structured_output: review })], limited, [result({ structured_output: review })]]);

      const attempt = await source.obtain(evalCaseFixtures.request({ gathered: lensed }));

      expect(attempt).toMatchObject({ valid: false, problems: ["lens-1 (correctness) stopped at a Claude usage limit"], usageLimit: { limitType: "five_hour" } });
    });
  });

  it("makes a run with no planned pass invalid without starting a session", async () => {
    const run = vi.fn<ReviewerSession["run"]>();

    const attempt = await new ClaudeReviewSource({ session: { run } }).obtain(evalCaseFixtures.request({ gathered: { ...gathered, passes: [] } }));

    expect(attempt).toEqual({ valid: false, problems: ["the gather planned no review pass"] });
    expect(run).not.toHaveBeenCalled();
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

  it("makes a usage-limited primary pass invalid with a reason of its own and carries the limit", async () => {
    const { source } = sourceFor([
      { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1_764_486_000, rateLimitType: "five_hour" } },
      result({ is_error: true, result: "You've hit your limit" }),
    ]);

    const attempt = await source.obtain(evalCaseFixtures.request({ gathered }));

    expect(attempt).toMatchObject({ valid: false, problems: ["the review session stopped at a Claude usage limit"], usageLimit: { limitType: "five_hour" } });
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
