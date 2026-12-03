import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { evalCaseFixtures } from "#src/eval/__tests__/fixtures/eval-case-fixtures.js";
import type { ReviewAttempt } from "#src/eval/models/review-attempt/review-attempt.js";
import type { PlantedCaseBuilder } from "#src/eval/services/case-builder/planted-case-builder.js";
import type { CaseContextGatherer } from "#src/eval/services/case-gathering/case-context-gatherer.js";
import type { CaseStore } from "#src/eval/services/case-store/case-store.js";
import { OfflineEvalRunner } from "#src/eval/services/eval-runner/offline-eval-runner.js";
import type { CaseFilingJudge } from "#src/eval/services/judge/case-filing-judge.js";
import { JudgeFailedError, JudgeUsageLimitError } from "#src/eval/services/judge/judge-errors.js";
import type { ReviewSource } from "#src/eval/services/review-sources/review-source.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

describe("OfflineEvalRunner", () => {
  const meta = {
    reviewer: "fake",
    model: "m",
    judgeModel: "jm",
    judgePromptSha256: "j".repeat(64),
    reviewerPromptSha256: "r".repeat(64),
    claudeCodeVersion: "2.1.322 (Claude Code)",
    requireFileCoverage: false,
    ensembleLenses: [],
    commit: "e".repeat(40),
  };
  const finding = reviewFixtures.newFinding();
  const hit: ReviewAttempt = { valid: true, review: reviewFixtures.review([finding], "CHANGES_NEEDED"), costUsd: 1, durationMs: 1000 };
  const miss: ReviewAttempt = { valid: true, review: reviewFixtures.review([], "APPROVED"), costUsd: 1, durationMs: 1000 };

  const harness = (options: { ids?: string[]; attempts?: ReviewAttempt[]; verdict?: () => Promise<{ same: boolean; reason: string }>; judgeCostPerCall?: number; gather?: Partial<ReturnType<typeof evalCaseFixtures.gathered>> } = {}) => {
    const ids = options.ids ?? ["case-a"];
    const attempts = [...(options.attempts ?? [hit])];
    const store: CaseStore = {
      ids: () => ids,
      load: (caseId) => evalCaseFixtures.plantedCase({ id: caseId }),
      patchPath: () => "plant.patch",
      recordHeadSha: () => undefined,
    };
    const builder: PlantedCaseBuilder = { build: vi.fn(() => evalCaseFixtures.built()) };
    const gatherer: CaseContextGatherer = { gather: vi.fn(() => evalCaseFixtures.gathered(options.gather)) };
    const obtain = vi.fn(async (): Promise<ReviewAttempt> => attempts.shift() ?? hit);
    const source: ReviewSource = { reviewer: "fake", obtain };
    let judgeSpent = 0;
    const judge: CaseFilingJudge = {
      enterCase: vi.fn(),
      commitCase: vi.fn(),
      judge: vi.fn(async () => {
        judgeSpent += options.judgeCostPerCall ?? 0;
        return options.verdict === undefined ? { same: true, reason: "same defect" } : options.verdict();
      }),
      spentUsd: () => judgeSpent,
    };
    const runner = (extra: { runs?: number[]; caseIds?: string[]; caseLimit?: number; costCapUsd?: number; reportFile?: string } = {}) =>
      new OfflineEvalRunner({ store, builder, gatherer, source, judge, lineWindow: 3, runs: extra.runs ?? [0], caseIds: extra.caseIds, caseLimit: extra.caseLimit, costCapUsd: extra.costCapUsd, reportFile: extra.reportFile, meta });
    return { runner, builder, gatherer, obtain, judge };
  };

  const root = mkdtempSync(join(tmpdir(), "offline-eval-runner-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("scores a valid review and reports it with its aggregate, noise floor and meta", async () => {
    const { runner } = harness();

    const report = await runner().run();

    expect(report.cases).toHaveLength(1);
    expect(report.cases[0]).toMatchObject({
      dataset: "planted-bugs-v1",
      caseId: "case-a",
      run: 0,
      reviewer: "fake",
      valid: true,
      problems: [],
      proposedOutcome: "CHANGES_NEEDED",
      score: { matches: [{ issue_id: "swallowed" }], recall: 1, cost_usd: 1, duration_ms: 1000 },
    });
    expect(report.aggregate["planted-bugs-v1"]?.overall.runs).toBe(1);
    expect(report.noiseFloor).toEqual([{ dataset: "planted-bugs-v1", repeats: 1, recall: { mean: 1, min: 1, max: 1 } }]);
    expect(report.invalidRuns).toBe(0);
    expect(report.meta).toEqual({ ...meta, truncated: false });
  });

  it("counts an invalid run, leaves it out of the aggregates and never scores it as an empty review", async () => {
    const { runner, judge } = harness({ ids: ["case-a", "case-b"], attempts: [{ valid: false, problems: ["the reviewer returned no structured review"] }, hit] });

    const report = await runner().run();

    expect(report.cases[0]).toEqual({ dataset: "planted-bugs-v1", caseId: "case-a", run: 0, reviewer: "fake", valid: false, problems: ["the reviewer returned no structured review"] });
    expect(report.invalidRuns).toBe(1);
    expect(report.aggregate["planted-bugs-v1"]?.cases.map((aggregate) => aggregate.case_id)).toEqual(["case-b"]);
    expect(judge.judge).toHaveBeenCalledTimes(1);
  });

  it("files each judgement under the case and repeat being scored", async () => {
    const { runner, judge } = harness({ ids: ["case-a", "case-b"] });

    await runner({ runs: [0, 1] }).run();

    expect(vi.mocked(judge.enterCase).mock.calls.map(([origin]) => origin)).toEqual([
      { dataset: "planted-bugs-v1", caseId: "case-a", run: 0 },
      { dataset: "planted-bugs-v1", caseId: "case-b", run: 0 },
      { dataset: "planted-bugs-v1", caseId: "case-a", run: 1 },
      { dataset: "planted-bugs-v1", caseId: "case-b", run: 1 },
    ]);
  });

  it("skips the review and records the run as invalid when the gatherer reports an incomplete reason", async () => {
    const { runner, obtain } = harness({ gather: { incompleteReason: "the recorded change touches 30000 lines" } });

    const report = await runner().run();

    expect(report.cases[0]).toMatchObject({ valid: false, problems: ["the recorded change touches 30000 lines"] });
    expect(report.invalidRuns).toBe(1);
    expect(obtain).not.toHaveBeenCalled();
  });

  it("builds each case once and gathers a fresh context for every repeat", async () => {
    const { runner, builder, gatherer } = harness({ ids: ["case-a", "case-b"] });

    await runner({ runs: [0, 1] }).run();

    expect(builder.build).toHaveBeenCalledTimes(2);
    expect(vi.mocked(gatherer.gather).mock.calls.map(([request]) => `${request.plantedCase.eval.id}:${request.run}`)).toEqual(["case-a:0", "case-b:0", "case-a:1", "case-b:1"]);
  });

  it("computes the noise floor from one recall per repeat", async () => {
    const { runner } = harness({ attempts: [hit, miss, hit] });

    const report = await runner({ runs: [0, 1, 2] }).run();

    const [floor] = report.noiseFloor;
    expect(floor?.repeats).toBe(3);
    expect(floor?.recall.mean).toBeCloseTo(2 / 3, 10);
    expect(floor?.recall).toMatchObject({ min: 0, max: 1 });
    expect(floor?.recall.sd).toBeCloseTo(Math.sqrt(1 / 3), 10);
  });

  it("reviews only the first N cases by id", async () => {
    const { runner } = harness({ ids: ["case-a", "case-b", "case-c"] });

    const report = await runner({ caseLimit: 2 }).run();

    expect(report.cases.map((entry) => entry.caseId)).toEqual(["case-a", "case-b"]);
    expect(report.meta.truncated).toBe(false);
  });

  it("reviews exactly the named cases, in the order given, then applies the limit to them", async () => {
    const { runner } = harness({ ids: ["case-a", "case-b", "case-c"] });

    const named = await runner({ caseIds: ["case-c", "case-a"] }).run();
    const limited = await runner({ caseIds: ["case-c", "case-b", "case-a"], caseLimit: 2 }).run();

    expect(named.cases.map((entry) => entry.caseId)).toEqual(["case-c", "case-a"]);
    expect(limited.cases.map((entry) => entry.caseId)).toEqual(["case-c", "case-b"]);
  });

  it("stops at the cost cap and marks the report truncated", async () => {
    const { runner, obtain } = harness({ ids: ["case-a", "case-b", "case-c"] });

    const report = await runner({ costCapUsd: 2 }).run();

    expect(report.cases.map((entry) => entry.caseId)).toEqual(["case-a", "case-b"]);
    expect(obtain).toHaveBeenCalledTimes(2);
    expect(report.meta).toMatchObject({ truncated: true, stopReason: "cost-cap" });
  });

  it("counts the cost of invalid runs toward the cap", async () => {
    const failed: ReviewAttempt = { valid: false, problems: ["Tier A coverage omits M-9"], costUsd: 2 };
    const { runner, obtain } = harness({ ids: ["case-a", "case-b", "case-c"], attempts: [failed, failed, hit] });

    const report = await runner({ costCapUsd: 3 }).run();

    expect(obtain).toHaveBeenCalledTimes(2);
    expect(report.cases.map((entry) => entry.valid)).toEqual([false, false]);
    expect(report.meta).toMatchObject({ truncated: true, stopReason: "cost-cap" });
  });

  it("counts the judge's cost toward the cap", async () => {
    const { runner, obtain } = harness({ ids: ["case-a", "case-b", "case-c"], attempts: [{ ...hit, costUsd: 0 }, { ...hit, costUsd: 0 }, hit], judgeCostPerCall: 1 });

    const report = await runner({ costCapUsd: 2 }).run();

    expect(obtain).toHaveBeenCalledTimes(2);
    expect(report.meta).toMatchObject({ truncated: true, stopReason: "cost-cap" });
  });

  it("is not truncated when the last review is the one that reaches the cost cap", async () => {
    const { runner } = harness({ ids: ["case-a", "case-b"] });

    const report = await runner({ costCapUsd: 2 }).run();

    expect(report.cases).toHaveLength(2);
    expect(report.meta.truncated).toBe(false);
  });

  it("aborts on a usage limit instead of scoring, keeping the limit in the report", async () => {
    const usageLimit = { resetsAt: new Date("2026-12-01T07:00:00Z"), limitType: "five_hour" };
    const { runner, obtain } = harness({ ids: ["case-a", "case-b"], attempts: [{ valid: false, problems: ["limit"], usageLimit }] });

    const report = await runner().run();

    expect(report.cases).toHaveLength(1);
    expect(report.cases[0]).toMatchObject({ valid: false, usageLimit: { resetsAt: new Date("2026-12-01T07:00:00.000Z"), limitType: "five_hour" } });
    expect(obtain).toHaveBeenCalledTimes(1);
    expect(report.meta).toMatchObject({ truncated: true, stopReason: "usage-limit" });
  });

  it("records a run whose judge hit the usage limit as invalid and aborts", async () => {
    const { runner } = harness({
      ids: ["case-a", "case-b"],
      verdict: async () => {
        throw new JudgeUsageLimitError({ issueId: "swallowed", usageLimit: { limitType: "seven_day" } });
      },
    });

    const report = await runner().run();

    expect(report.cases).toHaveLength(1);
    expect(report.cases[0]).toMatchObject({ valid: false, usageLimit: { limitType: "seven_day" } });
    expect(report.cases[0]?.score).toBeUndefined();
    expect(report.meta.stopReason).toBe("usage-limit");
  });

  it("records a run whose judge produced no verdict as invalid and still produces the report", async () => {
    const { runner } = harness({
      ids: ["case-a", "case-b"],
      verdict: async () => {
        throw new JudgeFailedError({ issueId: "swallowed", detail: "the judge call outlived its wall-clock limit" });
      },
    });

    const report = await runner().run();

    expect(report.cases.map((entry) => entry.valid)).toEqual([false, false]);
    expect(report.cases[0]?.problems).toEqual(["the judge gave no verdict for issue swallowed: the judge call outlived its wall-clock limit"]);
    expect(report.cases[0]?.score).toBeUndefined();
    expect(report.cases[0]?.usageLimit).toBeUndefined();
    expect(report.invalidRuns).toBe(2);
    expect(report.aggregate).toEqual({});
    expect(report.meta.truncated).toBe(false);
  });

  it("records a valid run with no reported cost or duration as unknown and leaves it out of the cost and duration aggregates", async () => {
    const unmeasured: ReviewAttempt = { valid: true, review: reviewFixtures.review([finding], "CHANGES_NEEDED") };
    const { runner } = harness({ ids: ["case-a", "case-b"], attempts: [unmeasured, { ...hit, costUsd: 4, durationMs: 2000 }] });

    const report = await runner().run();

    expect(report.cases[0]).toMatchObject({ valid: true, costUnknown: true, durationUnknown: true });
    expect(report.cases[1]?.costUnknown).toBeUndefined();
    const aggregate = report.aggregate["planted-bugs-v1"];
    expect(aggregate?.overall).toMatchObject({ runs: 2, cost_usd: { mean: 4 }, duration_ms: { mean: 2000 } });
    expect(aggregate?.cases.find((entry) => entry.case_id === "case-a")?.cost_usd).toBeUndefined();
    expect(aggregate?.cases.find((entry) => entry.case_id === "case-b")?.cost_usd).toEqual({ mean: 4, stddev: 0 });
  });

  it("leaves the incomplete final repeat of a truncated run out of the noise floor", async () => {
    const { runner } = harness({ ids: ["case-a", "case-b"], attempts: [hit, hit, miss, miss, hit] });

    const report = await runner({ runs: [0, 1, 2], costCapUsd: 5 }).run();

    expect(report.cases).toHaveLength(5);
    expect(report.meta).toMatchObject({ truncated: true, stopReason: "cost-cap" });
    expect(report.noiseFloor).toEqual([
      { dataset: "planted-bugs-v1", repeats: 2, recall: { mean: 0.5, sd: Math.sqrt(0.5), min: 0, max: 1 }, meanCaseSd: Math.sqrt(0.5) },
    ]);
  });

  it("saves the report after every case, marked interrupted until the run ends", async () => {
    const reportFile = join(root, "report", "eval-report.json");
    const { runner, judge } = harness({ ids: ["case-a", "case-b"] });
    const savedBefore: { cases: unknown[]; meta: { stop_reason?: string } }[] = [];
    vi.mocked(judge.enterCase).mockImplementation((origin) => {
      if (origin.caseId === "case-b") savedBefore.push(JSON.parse(readFileSync(reportFile, "utf8")));
    });

    await runner({ reportFile }).run();

    expect(savedBefore.map((saved) => [saved.cases.length, saved.meta.stop_reason])).toEqual([[1, "interrupted"]]);
    expect(JSON.parse(readFileSync(reportFile, "utf8"))).toMatchObject({ cases: [{}, {}], meta: { truncated: false } });
  });

  it("commits a case's verdicts only when the run is scored", async () => {
    const failing = harness({
      verdict: async () => {
        throw new JudgeFailedError({ issueId: "swallowed", detail: "no" });
      },
    });
    await failing.runner().run();
    expect(failing.judge.commitCase).not.toHaveBeenCalled();

    const passing = harness();
    await passing.runner().run();
    expect(passing.judge.commitCase).toHaveBeenCalledTimes(1);
  });
});
