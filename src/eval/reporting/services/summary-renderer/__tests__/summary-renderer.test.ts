import { describe, expect, it } from "vitest";
import { evalReportFixtures as fixtures } from "#src/eval/reporting/__tests__/fixtures/eval-report-fixtures.js";
import { MarkdownSummaryRenderer } from "#src/eval/reporting/services/summary-renderer/summary-renderer.js";
import { shardReportMerger } from "#src/eval/reporting/services/shard-report-merger/shard-report-merger.js";

describe("MarkdownSummaryRenderer", () => {
  const renderer = new MarkdownSummaryRenderer();
  const merged = (reports: ReturnType<typeof fixtures.report>[], missingShards = 0) => ({
    report: shardReportMerger.merge({ reports, missingShards }),
    receivedShards: reports.length,
    missingShards,
  });
  const twoRepeats = [
    fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1, costUsd: 0.5 })]),
    fixtures.report([fixtures.scoredRun({ caseId: "a", run: 1, recall: 0.5, costUsd: 0.25 }), fixtures.invalidRun({ caseId: "b", run: 1 })]),
  ];

  it("writes one row per dataset with recall spread, cost estimate, and valid and invalid runs", () => {
    const text = renderer.render(merged(twoRepeats));

    expect(text).toContain("| planted-bugs-v1 | 0.75 ± 0.35 (2 repeats) | 0.00 | 1.00 | 0.75 | 1 s | 2 | 1 |");
    expect(text).toContain("Cost, estimate (USD)");
    expect(text).not.toContain("TRUNCATED");
  });

  it("lists the model, judge model, prompt hashes and shard counts", () => {
    const text = renderer.render(merged(twoRepeats));

    expect(text).toContain("| Model | claude-opus-5-5 |");
    expect(text).toContain("| Judge model | claude-sonnet-5-5 |");
    expect(text).toContain(`| Judge prompt sha256 | \`${"j".repeat(64)}\` |`);
    expect(text).toContain(`| Reviewer prompt sha256 | \`${"r".repeat(64)}\` |`);
    expect(text).toContain("| Shards | 2 merged, 0 missing |");
  });

  it("states whether file coverage was required", () => {
    const required = [fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })], { meta: { requireFileCoverage: true } })];

    expect(renderer.render(merged(twoRepeats))).toContain("| File coverage required | no |");
    expect(renderer.render(merged(required))).toContain("| File coverage required | yes |");
  });

  it("lists the lens passes, or none for a single pass", () => {
    const lensed = [fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })], { meta: { ensembleLenses: ["correctness", "design"] } })];

    expect(renderer.render(merged(twoRepeats))).toContain("| Lens passes | none |");
    expect(renderer.render(merged(lensed))).toContain("| Lens passes | correctness, design |");
    expect(renderer.render(merged(twoRepeats))).toContain("| Lens model | not used |");
    const withSettings = [fixtures.report([fixtures.scoredRun({ caseId: "a", run: 0, recall: 1 })], { meta: { ensembleLenses: ["design"], lensModel: "m1", lensMaxTurns: 40 } })];
    expect(renderer.render(merged(withSettings))).toContain("| Lens max turns | 40 |");
  });

  it("states that a single repeat has no spread", () => {
    expect(renderer.render(merged([twoRepeats[0] as (typeof twoRepeats)[number]]))).toContain("1.00 (1 repeat, no spread)");
  });

  it("opens with a truncation notice naming the reason and the missing shards", () => {
    const limited = fixtures.report([fixtures.invalidRun({ caseId: "a", run: 0, usageLimit: true })], { stopReason: "usage-limit" });

    const text = renderer.render(merged([limited], 2));

    expect(text).toContain("> **TRUNCATED (usage-limit).**");
    expect(text).toContain("2 planned shard(s) uploaded no report.");
    expect(text).toContain("| planted-bugs-v1 | n/a | n/a | n/a | 0.00 | n/a | 0 | 1 |");
  });
});
