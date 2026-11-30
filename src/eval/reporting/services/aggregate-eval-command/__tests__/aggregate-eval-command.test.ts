import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvalInputSchema } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import type { EvalReport } from "#src/eval/models/eval-report/eval-report.js";
import { evalReportFixtures as fixtures } from "#src/eval/reporting/__tests__/fixtures/eval-report-fixtures.js";
import { DirectoryAggregateEvalCommand } from "#src/eval/reporting/services/aggregate-eval-command/aggregate-eval-command.js";
import { NoShardReportsError } from "#src/eval/reporting/services/shard-report-merger/shard-report-merger-errors.js";
import { EvalReportWireSchema } from "#src/eval/schemas/eval-report/eval-report-schema.js";

describe("DirectoryAggregateEvalCommand", () => {
  let root: string;
  let stdout: string[];

  const writeShard = (name: string, report: EvalReport) => {
    mkdirSync(join(root, "shards", name), { recursive: true });
    writeFileSync(join(root, "shards", name, "eval-report.json"), JSON.stringify(EvalReportWireSchema.parse(report)));
  };
  const command = (env: Record<string, string> = {}) =>
    new DirectoryAggregateEvalCommand({
      environment: { evalInput: () => EvalInputSchema.parse({ EVAL_SHARDS_DIR: join(root, "shards"), EVAL_OUT_DIR: join(root, "out"), GITHUB_STEP_SUMMARY: join(root, "step-summary.md"), ...env }) },
    });
  const metrics = () => JSON.parse(readFileSync(join(root, "out", "metrics.json"), "utf8"));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "aggregate-command-"));
    stdout = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("merges every shard report into metrics.json, summary.md and the step summary", async () => {
    writeShard("eval-shard-0", fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })]));
    writeShard("eval-shard-1", fixtures.report([fixtures.scoredRun({ caseId: "a", run: 1, recall: 0.5 })]));

    const exitCode = await command({ EVAL_EXPECTED_SHARDS: "2" }).run();

    expect(exitCode).toBe(0);
    expect(metrics()).toMatchObject({ shards: { received: 2, missing: 0 }, meta: { truncated: false }, noise_floor: [{ dataset: "planted-bugs-v1", repeats: 2 }] });
    expect(readFileSync(join(root, "out", "summary.md"), "utf8")).toContain("| planted-bugs-v1 | 0.75 ± 0.35 (2 repeats)");
    expect(readFileSync(join(root, "step-summary.md"), "utf8")).toContain("## Evaluation");
  });

  it("exits 1 and reports a truncated run when a shard stopped at the usage limit", async () => {
    writeShard("eval-shard-0", fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })]));
    writeShard("eval-shard-1", fixtures.report([fixtures.invalidRun({ caseId: "a", run: 1, usageLimit: true })], { stopReason: "usage-limit" }));

    const exitCode = await command().run();

    expect(exitCode).toBe(1);
    expect(metrics().meta).toMatchObject({ truncated: true, stop_reason: "usage-limit" });
    expect(stdout.join("")).toContain("::warning title=Evaluation truncated::stopped at usage-limit");
  });

  it("exits 1 when a shard was interrupted before it finished", async () => {
    writeShard("eval-shard-0", fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })]));
    writeShard("eval-shard-1", fixtures.report([fixtures.scoredRun({ caseId: "a", run: 1, recall: 1 })], { stopReason: "interrupted" }));

    const exitCode = await command({ EVAL_EXPECTED_SHARDS: "2" }).run();

    expect(exitCode).toBe(1);
    expect(metrics().meta).toMatchObject({ truncated: true, stop_reason: "interrupted" });
  });

  it("reports planned shards that uploaded nothing as missing and exits 1", async () => {
    writeShard("eval-shard-0", fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })]));

    const exitCode = await command({ EVAL_EXPECTED_SHARDS: "3" }).run();

    expect(exitCode).toBe(1);
    expect(metrics()).toMatchObject({ shards: { received: 1, missing: 2 }, meta: { truncated: true, stop_reason: "missing-shards" } });
  });

  it("exits 0 for a cost cap the caller asked for, while still reporting the truncation", async () => {
    writeShard("eval-shard-0", fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })], { stopReason: "cost-cap" }));

    expect(await command().run()).toBe(0);
    expect(metrics().meta).toMatchObject({ truncated: true, stop_reason: "cost-cap" });
  });

  it("exits 1 and reports missing shards when a cost-capped shard is all that uploaded", async () => {
    writeShard("eval-shard-0", fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })], { stopReason: "cost-cap" }));

    const exitCode = await command({ EVAL_EXPECTED_SHARDS: "2" }).run();

    expect(exitCode).toBe(1);
    expect(metrics()).toMatchObject({ shards: { received: 1, missing: 1 }, meta: { truncated: true, stop_reason: "missing-shards" } });
  });

  it("fails with a named error when the shards folder holds no report", async () => {
    await expect(command().run()).rejects.toThrow(NoShardReportsError);

    mkdirSync(join(root, "shards"), { recursive: true });
    await expect(command().run()).rejects.toThrow(NoShardReportsError);
  });
});
