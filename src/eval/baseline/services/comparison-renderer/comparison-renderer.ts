import type { BaselineComparison, DatasetComparison } from "#src/eval/baseline/models/baseline-comparison/baseline-comparison.js";

/** Renders a baseline comparison, or the refusal to make one, as the markdown and annotations a reader of the workflow run sees. */
export interface ComparisonRenderer {
  /** A section for the step summary: one row per dataset with the delta beside the baseline sd, then one row per case. */
  summary(comparison: BaselineComparison): string;
  /** One `::notice::` annotation line per dataset. */
  notice(comparison: BaselineComparison): string;
  /** A section saying the comparison was refused and why; it holds no figures. */
  refusalSummary(reason: string): string;
  /** A `::warning::` annotation line for a refused comparison. */
  refusalNotice(reason: string): string;
}

export class MarkdownComparisonRenderer implements ComparisonRenderer {
  summary(comparison: BaselineComparison): string {
    return [
      "## Recall against the baseline",
      "",
      "| Dataset | Cases compared | Baseline recall | This run | Delta | Baseline sd across repeats |",
      "| --- | --- | --- | --- | --- | --- |",
      ...comparison.datasets.map((dataset) => this.row(dataset)),
      "",
      "Baseline recall is the baseline's per-case mean on the cases this run scored. The baseline sd is the spread of the whole dataset across the baseline's repeats. A subset review is noisy, so treat a delta inside that spread as no signal and decide adoption on a full dispatched run.",
      "",
      `Judge: ${comparison.judgeModel}, prompt sha256 \`${comparison.judgePromptSha256}\`, the same as the baseline's.`,
      "",
      ...comparison.datasets.flatMap((dataset) => this.cases(dataset)),
    ].join("\n");
  }

  notice(comparison: BaselineComparison): string {
    return comparison.datasets
      .map((dataset) => `::notice title=Recall against the baseline::${dataset.dataset}: ${this.number(dataset.runRecall)} against ${this.number(dataset.baselineRecall)} on ${dataset.cases.length} cases (delta ${this.delta(dataset.delta)}, baseline sd ${this.sd(dataset)})`)
      .join("\n");
  }

  refusalSummary(reason: string): string {
    return ["## Recall against the baseline", "", `**Comparison refused.** ${reason}.`, ""].join("\n");
  }

  refusalNotice(reason: string): string {
    return `::warning title=Baseline comparison refused::${reason.replaceAll("\n", " ")}`;
  }

  private row(dataset: DatasetComparison): string {
    const cells = [dataset.dataset, String(dataset.cases.length), this.number(dataset.baselineRecall), this.number(dataset.runRecall), this.delta(dataset.delta), this.sd(dataset)];
    return `| ${cells.join(" | ")} |`;
  }

  private cases(dataset: DatasetComparison): string[] {
    const skipped = dataset.skipped.map((entry) => `- ${entry.caseId}: left out, ${entry.reason}`);
    return [
      `<details><summary>${dataset.dataset}: recall per case</summary>`,
      "",
      "| Case | Baseline | This run | Delta |",
      "| --- | --- | --- | --- |",
      ...dataset.cases.map((entry) => `| ${entry.caseId} | ${this.number(entry.baselineRecall)} | ${this.number(entry.runRecall)} | ${this.delta(entry.delta)} |`),
      "",
      ...(skipped.length === 0 ? [] : [...skipped, ""]),
      "</details>",
      "",
    ];
  }

  private sd(dataset: DatasetComparison): string {
    if (dataset.baselineSd === undefined) return "n/a (1 repeat)";

    return `${this.number(dataset.baselineSd)} (${dataset.baselineRepeats ?? "?"} repeats)`;
  }

  private number(value: number): string {
    return value.toFixed(2);
  }

  private delta(value: number): string {
    const text = this.number(value);
    return value > 0 && text !== "0.00" ? `+${text}` : text === "-0.00" ? "0.00" : text;
  }
}

export const comparisonRenderer: ComparisonRenderer = new MarkdownComparisonRenderer();
