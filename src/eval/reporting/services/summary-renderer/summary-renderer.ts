import type { AggregateReport } from "@good-ground-collective/flight-rules/review/eval";
import type { DatasetNoiseFloor, EvalCaseRun } from "#src/eval/models/eval-report/eval-report.js";
import type { MergedRun } from "#src/eval/reporting/models/merged-run/merged-run.js";

/** Renders a merged run as the markdown a reader of the workflow run sees. */
export interface SummaryRenderer {
  /** One row per dataset, never blended; a run that stopped early opens with a notice saying why. */
  render(run: MergedRun): string;
}

export class MarkdownSummaryRenderer implements SummaryRenderer {
  render(run: MergedRun): string {
    const { report } = run;
    const datasets = [...new Set(report.cases.map((entry) => entry.dataset))].sort();
    const rows = datasets.map((dataset) => this.row(dataset, report.cases.filter((entry) => entry.dataset === dataset), report.aggregate[dataset], report.noiseFloor.find((floor) => floor.dataset === dataset)));

    return [
      "## Evaluation",
      "",
      ...this.notice(run),
      "| Dataset | Recall (mean ± sd across repeats) | Union recall | Precision | Cost, estimate (USD) | Mean duration | Valid runs | Invalid runs |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
      ...rows,
      "",
      "Cost is the sum of `cost_usd` over the valid runs and an estimate: runs that reported no cost, and invalid runs, are not counted.",
      "",
      "| Setting | Value |",
      "| --- | --- |",
      `| Reviewer | ${report.meta.reviewer} |`,
      `| Model | ${report.meta.model ?? "not used"} |`,
      `| Judge model | ${report.meta.judgeModel} |`,
      `| Judge prompt sha256 | \`${report.meta.judgePromptSha256}\` |`,
      `| Reviewer prompt sha256 | \`${report.meta.reviewerPromptSha256}\` |`,
      `| Claude Code | ${report.meta.claudeCodeVersion} |`,
      `| File coverage required | ${report.meta.requireFileCoverage ? "yes" : "no"} |`,
      `| Lens passes | ${report.meta.ensembleLenses.length === 0 ? "none" : report.meta.ensembleLenses.join(", ")} |`,
      `| Lens model | ${report.meta.lensModel ?? "not used"} |`,
      `| Lens max turns | ${report.meta.lensMaxTurns ?? "not used"} |`,
      `| Commit | \`${report.meta.commit.slice(0, 12)}\` |`,
      `| Shards | ${run.receivedShards} merged, ${run.missingShards} missing |`,
      "",
    ].join("\n");
  }

  private notice(run: MergedRun): string[] {
    const { stopReason } = run.report.meta;
    if (!run.report.meta.truncated) return [];

    const missing = run.missingShards > 0 ? ` ${run.missingShards} planned shard(s) uploaded no report.` : "";
    return [`> **TRUNCATED (${stopReason ?? "unknown"}).** The run stopped before reviewing every selected case and repeat, so these figures are partial.${missing}`, ""];
  }

  private row(dataset: string, cases: readonly EvalCaseRun[], aggregate: AggregateReport | undefined, floor: DatasetNoiseFloor | undefined): string {
    const overall = aggregate?.overall;
    const cost = cases.reduce((sum, entry) => sum + (entry.valid && entry.costUnknown !== true ? (entry.score?.cost_usd ?? 0) : 0), 0);
    const invalid = cases.filter((entry) => !entry.valid).length;
    const cells = [
      dataset,
      this.recall(floor),
      this.number(overall?.union_recall),
      this.number(overall?.precision?.mean),
      cost.toFixed(2),
      overall?.duration_ms === undefined ? "n/a" : `${(overall.duration_ms.mean / 1000).toFixed(0)} s`,
      String(overall?.runs ?? 0),
      String(invalid),
    ];
    return `| ${cells.join(" | ")} |`;
  }

  private recall(floor: DatasetNoiseFloor | undefined): string {
    if (floor === undefined) return "n/a";
    if (floor.recall.sd === undefined) return `${floor.recall.mean.toFixed(2)} (1 repeat, no spread)`;

    return `${floor.recall.mean.toFixed(2)} ± ${floor.recall.sd.toFixed(2)} (${floor.repeats} repeats)`;
  }

  private number(value: number | undefined): string {
    return value === undefined ? "n/a" : value.toFixed(2);
  }
}

export const summaryRenderer: SummaryRenderer = new MarkdownSummaryRenderer();
