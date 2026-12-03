import { describe, expect, it } from "vitest";
import type { BaselineComparison, DatasetComparison } from "#src/eval/baseline/models/baseline-comparison/baseline-comparison.js";
import { MarkdownComparisonRenderer } from "#src/eval/baseline/services/comparison-renderer/comparison-renderer.js";

describe("MarkdownComparisonRenderer", () => {
  const renderer = new MarkdownComparisonRenderer();
  const dataset: DatasetComparison = {
    dataset: "planted-bugs-v1",
    cases: [
      { caseId: "a", baselineRecall: 1, runRecall: 1, delta: 0 },
      { caseId: "b", baselineRecall: 1, runRecall: 0.5, delta: -0.5 },
    ],
    skipped: [{ caseId: "c", reason: "no valid scored run" }],
    baselineRecall: 1,
    runRecall: 0.75,
    delta: -0.25,
    baselineSd: 0.015,
    baselineRepeats: 5,
  };
  const comparison: BaselineComparison = { judgeModel: "judge-1", judgePromptSha256: "abc", datasets: [dataset] };

  it("writes the delta beside the baseline sd in one row per dataset", () => {
    expect(renderer.summary(comparison)).toContain("| planted-bugs-v1 | 2 | 1.00 | 0.75 | -0.25 | 0.01 (5 repeats) |");
  });

  it("lists each case and the cases left out", () => {
    const text = renderer.summary(comparison);

    expect(text).toContain("| b | 1.00 | 0.50 | -0.50 |");
    expect(text).toContain("- c: left out, no valid scored run");
  });

  it("signs a positive delta", () => {
    const better = { ...comparison, datasets: [{ ...dataset, delta: 0.25 }] };

    expect(renderer.summary(better)).toContain("| +0.25 |");
  });

  it("renders a delta that rounds to zero as 0.00 without a sign", () => {
    const up = { ...comparison, datasets: [{ ...dataset, delta: 0.001 }] };
    const down = { ...comparison, datasets: [{ ...dataset, delta: -0.001 }] };

    expect(renderer.summary(up)).toContain("| 0.75 | 0.00 |");
    expect(renderer.summary(down)).toContain("| 0.75 | 0.00 |");
  });

  it("says there is no spread for a single-repeat baseline", () => {
    const { baselineSd: _sd, ...single } = dataset;

    expect(renderer.summary({ ...comparison, datasets: [single] })).toContain("n/a (1 repeat)");
  });

  it("writes one notice annotation per dataset", () => {
    expect(renderer.notice(comparison)).toBe(
      "::notice title=Recall against the baseline::planted-bugs-v1: 0.75 against 1.00 on 2 cases (delta -0.25, baseline sd 0.01 (5 repeats))",
    );
  });

  it("renders a refusal without figures", () => {
    expect(renderer.refusalSummary("judges differ")).toContain("**Comparison refused.** judges differ.");
    expect(renderer.refusalNotice("judges\ndiffer")).toBe("::warning title=Baseline comparison refused::judges differ");
  });
});
