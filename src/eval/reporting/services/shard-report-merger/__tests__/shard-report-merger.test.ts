import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { evalReportFixtures as fixtures } from "#src/eval/reporting/__tests__/fixtures/eval-report-fixtures.js";
import { ConcatenatingShardReportMerger } from "#src/eval/reporting/services/shard-report-merger/shard-report-merger.js";
import { DuplicateShardRunError, ShardConfigurationMismatchError } from "#src/eval/reporting/services/shard-report-merger/shard-report-merger-errors.js";

describe("ConcatenatingShardReportMerger", () => {
  const merger = new ConcatenatingShardReportMerger();
  const repeat0 = fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 }), fixtures.scoredRun({ caseId: "b", run: 0, recall: 0.5 })]);
  const repeat1 = fixtures.report([fixtures.scoredRun({ caseId: "a", run: 1, recall: 0.5 }), fixtures.scoredRun({ caseId: "b", run: 1, recall: 0.5 })]);

  it("recomputes the aggregate and noise floor over every shard's runs", () => {
    const merged = merger.merge({ reports: [repeat1, repeat0] });

    expect(merged.cases.map((entry) => `${entry.caseId}:${entry.run}`)).toEqual(["a:0", "b:0", "a:1", "b:1"]);
    expect(merged.aggregate["planted-bugs-v1"]?.overall.runs).toBe(4);
    expect(merged.noiseFloor).toHaveLength(1);
    expect(merged.noiseFloor[0]).toMatchObject({ dataset: "planted-bugs-v1", repeats: 2, recall: { mean: 0.625, min: 0.5, max: 0.75 } });
    expect(merged.meta).toEqual({ ...fixtures.meta(), truncated: false });
  });

  it("keeps datasets apart instead of blending them", () => {
    const mined = fixtures.report([fixtures.scoredRun({ dataset: "mined-v1", caseId: "m", run: 0, recall: 0 })]);

    const merged = merger.merge({ reports: [repeat0, mined] });

    expect(Object.keys(merged.aggregate)).toEqual(["mined-v1", "planted-bugs-v1"]);
    expect(merged.aggregate["mined-v1"]?.overall.runs).toBe(1);
    expect(merged.noiseFloor.map((floor) => [floor.dataset, floor.recall.mean])).toEqual([["mined-v1", 0], ["planted-bugs-v1", 0.75]]);
  });

  it("counts invalid runs and leaves them out of the aggregate", () => {
    const withInvalid = fixtures.report([fixtures.invalidRun({ caseId: "c", run: 1 })]);

    const merged = merger.merge({ reports: [repeat0, withInvalid] });

    expect(merged.invalidRuns).toBe(1);
    expect(merged.aggregate["planted-bugs-v1"]?.overall.runs).toBe(2);
  });

  it("marks the merge truncated by the usage limit before the cost cap", () => {
    const capped = fixtures.report([fixtures.scoredRun({ caseId: "a", run: 1, recall: 1 })], { stopReason: "cost-cap" });
    const limited = fixtures.report([fixtures.invalidRun({ caseId: "b", run: 1, usageLimit: true })], { stopReason: "usage-limit" });

    expect(merger.merge({ reports: [repeat0, capped] }).meta).toMatchObject({ truncated: true, stopReason: "cost-cap" });
    expect(merger.merge({ reports: [capped, limited] }).meta).toMatchObject({ truncated: true, stopReason: "usage-limit" });
  });

  it("names an interrupted shard after missing shards and before a cost cap", () => {
    const interrupted = fixtures.report([fixtures.scoredRun({ caseId: "a", run: 1, recall: 1 })], { stopReason: "interrupted" });
    const capped = fixtures.report([fixtures.scoredRun({ caseId: "b", run: 1, recall: 1 })], { stopReason: "cost-cap" });

    expect(merger.merge({ reports: [interrupted, capped] }).meta).toMatchObject({ truncated: true, stopReason: "interrupted" });
    expect(merger.merge({ reports: [interrupted], missingShards: 1 }).meta).toMatchObject({ stopReason: "missing-shards" });
  });

  it("merges shards that ran no model, and refuses a mix of shards with and without one", () => {
    const noModel = (run: number) => fixtures.report([fixtures.scoredRun({ caseId: "a", run, recall: 1 })], { meta: { model: undefined } });

    expect(merger.merge({ reports: [noModel(0), noModel(1)] }).meta.model).toBeUndefined();
    expect(() => merger.merge({ reports: [noModel(0), repeat1] })).toThrow(/shards disagree on model/);
  });

  it("names missing shards before a cost cap", () => {
    const capped = fixtures.report([fixtures.scoredRun({ caseId: "a", run: 1, recall: 1 })], { stopReason: "cost-cap" });

    expect(merger.merge({ reports: [capped], missingShards: 1 }).meta).toMatchObject({ truncated: true, stopReason: "missing-shards" });
  });

  it("marks the merge truncated when planned shards uploaded nothing", () => {
    expect(merger.merge({ reports: [repeat0], missingShards: 2 }).meta).toMatchObject({ truncated: true, stopReason: "missing-shards" });
  });

  it("refuses shards judged by different judge prompts", () => {
    const other = fixtures.report([fixtures.scoredRun({ caseId: "a", run: 1, recall: 1 })], { meta: { judgePromptSha256: "x".repeat(64) } });

    expect(() => merger.merge({ reports: [repeat0, other] })).toThrow(ShardConfigurationMismatchError);
    expect(() => merger.merge({ reports: [repeat0, other] })).toThrow(/judgePromptSha256/);
  });

  it("refuses shards that disagree on whether file coverage was required", () => {
    const other = fixtures.report([fixtures.scoredRun({ caseId: "a", run: 1, recall: 1 })], { meta: { requireFileCoverage: true } });

    expect(() => merger.merge({ reports: [repeat0, other] })).toThrow(new ShardConfigurationMismatchError({ field: "requireFileCoverage", values: ["false", "true"] }));
  });

  it("carries the agreed file-coverage setting into the merged report", () => {
    const on = (run: number) => fixtures.report([fixtures.scoredRun({ caseId: "a", run, recall: 1 })], { meta: { requireFileCoverage: true } });

    expect(merger.merge({ reports: [on(0), on(1)] }).meta.requireFileCoverage).toBe(true);
  });

  it("refuses shards that ran with different lens passes, including the same lenses in another order", () => {
    const withLenses = (run: number, ensembleLenses: string[]) => fixtures.report([fixtures.scoredRun({ caseId: "a", run, recall: 1 })], { meta: { ensembleLenses } });

    expect(() => merger.merge({ reports: [repeat0, withLenses(1, ["correctness"])] })).toThrow(new ShardConfigurationMismatchError({ field: "ensembleLenses", values: ["none", "correctness"] }));
    expect(() => merger.merge({ reports: [withLenses(0, ["design", "testing"]), withLenses(1, ["testing", "design"])] })).toThrow(ShardConfigurationMismatchError);
  });

  it("refuses shards that ran their lens passes with a different model or turn budget", () => {
    const lensed = (run: number, meta: { lensModel: string; lensMaxTurns: number }) =>
      fixtures.report([fixtures.scoredRun({ caseId: "a", run, recall: 1 })], { meta: { ensembleLenses: ["design"], ...meta } });

    expect(() => merger.merge({ reports: [lensed(0, { lensModel: "m1", lensMaxTurns: 40 }), lensed(1, { lensModel: "m2", lensMaxTurns: 40 })] })).toThrow(
      new ShardConfigurationMismatchError({ field: "lensModel", values: ["m1", "m2"] }),
    );
    expect(() => merger.merge({ reports: [lensed(0, { lensModel: "m1", lensMaxTurns: 40 }), lensed(1, { lensModel: "m1", lensMaxTurns: 50 })] })).toThrow(
      new ShardConfigurationMismatchError({ field: "lensMaxTurns", values: ["40", "50"] }),
    );
  });

  it("carries the agreed lens model and turn budget into the merged report", () => {
    const lensed = (run: number) => fixtures.report([fixtures.scoredRun({ caseId: "a", run, recall: 1 })], { meta: { ensembleLenses: ["design"], lensModel: "m1", lensMaxTurns: 40 } });

    expect(merger.merge({ reports: [lensed(0), lensed(1)] }).meta).toMatchObject({ lensModel: "m1", lensMaxTurns: 40 });
  });

  it("refuses shards that ran with different lens prompts", () => {
    const lensed = (run: number, meta: { lensTemplateSha256: string; design: string }) =>
      fixtures.report([fixtures.scoredRun({ caseId: "a", run, recall: 1 })], {
        meta: { ensembleLenses: ["design"], lensTemplateSha256: meta.lensTemplateSha256, lensPromptSha256: { design: meta.design } },
      });

    expect(() => merger.merge({ reports: [lensed(0, { lensTemplateSha256: "t", design: "b" }), lensed(1, { lensTemplateSha256: "t", design: "c" })] })).toThrow(
      new ShardConfigurationMismatchError({ field: "lens prompts", values: ["[template (sha256 t), design (sha256 b)]", "[template (sha256 t), design (sha256 c)]"] }),
    );
    expect(() => merger.merge({ reports: [lensed(0, { lensTemplateSha256: "t", design: "b" }), lensed(1, { lensTemplateSha256: "u", design: "b" })] })).toThrow(ShardConfigurationMismatchError);
  });

  it("carries the agreed lens prompt hashes into the merged report, and none for shards without lenses", () => {
    const hashes = { lensTemplateSha256: "t", lensPromptSha256: { design: "b" } };
    const lensed = (run: number) => fixtures.report([fixtures.scoredRun({ caseId: "a", run, recall: 1 })], { meta: { ensembleLenses: ["design"], ...hashes } });

    expect(merger.merge({ reports: [lensed(0), lensed(1)] }).meta).toMatchObject(hashes);
    const bare = Object.keys(merger.merge({ reports: [repeat0, repeat1] }).meta);
    expect(bare).not.toContain("lensTemplateSha256");
    expect(bare).not.toContain("lensPromptSha256");
  });

  it("carries the agreed lens passes into the merged report", () => {
    const withLenses = (run: number) => fixtures.report([fixtures.scoredRun({ caseId: "a", run, recall: 1 })], { meta: { ensembleLenses: ["correctness", "design"] } });

    expect(merger.merge({ reports: [withLenses(0), withLenses(1)] }).meta.ensembleLenses).toEqual(["correctness", "design"]);
  });

  it("refuses a case reviewed twice at the same repeat", () => {
    expect(() => merger.merge({ reports: [repeat0, repeat0] })).toThrow(DuplicateShardRunError);
  });

  it("refuses an empty list of reports", () => {
    expect(() => merger.merge({ reports: [] })).toThrow(ZodError);
  });
});
