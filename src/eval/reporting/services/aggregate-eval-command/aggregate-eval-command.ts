import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { z } from "zod";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { baselineComparer } from "#src/eval/baseline/services/baseline-comparer/baseline-comparer.js";
import {
  BaselineDatasetMissingError,
  EnsembleLensesMismatchError,
  FileCoverageMismatchError,
  JudgeMismatchError,
  LensSettingsMismatchError,
  NoComparableCasesError,
} from "#src/eval/baseline/services/baseline-comparer/baseline-comparer-errors.js";
import { BaselineInvalidError, BaselineMissingError, BaselineUnreadableError } from "#src/eval/baseline/services/baseline-source/baseline-source-errors.js";
import { baselineSource } from "#src/eval/baseline/services/baseline-source/baseline-source.js";
import { comparisonRenderer } from "#src/eval/baseline/services/comparison-renderer/comparison-renderer.js";
import type { EvalReport } from "#src/eval/models/eval-report/eval-report.js";
import type { MergedRun } from "#src/eval/reporting/models/merged-run/merged-run.js";
import { EvalReportJsonSchema } from "#src/eval/reporting/schemas/eval-report-file/eval-report-file-schema.js";
import { MetricsWireSchema } from "#src/eval/reporting/schemas/metrics-file/metrics-file-schema.js";
import { shardReportMerger } from "#src/eval/reporting/services/shard-report-merger/shard-report-merger.js";
import { NoShardReportsError, ShardReportInvalidError } from "#src/eval/reporting/services/shard-report-merger/shard-report-merger-errors.js";
import { summaryRenderer } from "#src/eval/reporting/services/summary-renderer/summary-renderer.js";
import type { EvalCommand } from "#src/eval/services/eval-command/eval-command.js";

const DirectoryAggregateEvalCommandPropsSchema = z.object({
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where the shards folder, expected shard count and output locations come from."),
});
export type DirectoryAggregateEvalCommandProps = z.input<typeof DirectoryAggregateEvalCommandPropsSchema>;

/**
 * Merges the `eval-report.json` of every shard found under the shards folder, then writes `metrics.json` and
 * `summary.md` to the output folder and appends the summary to the step summary when there is one. With
 * `EVAL_BASELINE_PATH`, the summary also sets the run's recall beside the baseline's on the same case ids. A shard report the
 * folder lacks, compared with the expected shard count, is reported as missing and never ignored.
 */
export class DirectoryAggregateEvalCommand implements EvalCommand {
  private readonly props: z.output<typeof DirectoryAggregateEvalCommandPropsSchema>;

  constructor(props: DirectoryAggregateEvalCommandProps) {
    this.props = DirectoryAggregateEvalCommandPropsSchema.parse(props);
  }

  /** Exits 1 when the merged run stopped at a Claude usage limit or lacks planned shards; a cost cap the caller asked for exits 0. */
  async run(): Promise<number> {
    const input = this.props.environment.evalInput();
    const shardsDir = resolve(input.EVAL_SHARDS_DIR);
    const outDir = resolve(input.EVAL_OUT_DIR);

    const reports = this.shardReports(shardsDir);
    const missingShards = Math.max(0, (input.EVAL_EXPECTED_SHARDS ?? reports.length) - reports.length);
    const merged: MergedRun = { report: shardReportMerger.merge({ reports, missingShards }), receivedShards: reports.length, missingShards };
    const summary = summaryRenderer.render(merged);

    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "metrics.json"), `${JSON.stringify(MetricsWireSchema.parse(merged), null, 2)}\n`);
    writeFileSync(join(outDir, "summary.md"), summary);
    if (input.GITHUB_STEP_SUMMARY !== undefined) appendFileSync(input.GITHUB_STEP_SUMMARY, `${summary}\n`);

    const code = this.report(merged, outDir);
    if (input.EVAL_BASELINE_PATH === undefined) return code;

    const comparison = this.compare(merged, resolve(input.EVAL_BASELINE_PATH));
    appendFileSync(join(outDir, "summary.md"), comparison.section);
    if (input.GITHUB_STEP_SUMMARY !== undefined) appendFileSync(input.GITHUB_STEP_SUMMARY, `${comparison.section}\n`);

    return comparison.failed ? 1 : code;
  }

  /**
   * The step-summary section comparing the run with the baseline, with its annotation printed, run after the run's own
   * files are written. A refusal (another judge, another file-coverage or lens setting, a dataset or cases the baseline lacks) becomes a section and a warning
   * without figures and does not fail the job. A baseline file that is missing, unreadable or not a metrics file is a
   * misconfiguration: it is reported the same way, and the job exits 1.
   */
  private compare(merged: MergedRun, baselinePath: string): { section: string; failed: boolean } {
    try {
      const comparison = baselineComparer.compare({ report: merged.report, baseline: baselineSource.load(baselinePath) });
      process.stdout.write(`${comparisonRenderer.notice(comparison)}\n`);
      return { section: `\n${comparisonRenderer.summary(comparison)}`, failed: false };
    } catch (error) {
      const refused =
        error instanceof JudgeMismatchError ||
        error instanceof FileCoverageMismatchError ||
        error instanceof EnsembleLensesMismatchError ||
        error instanceof LensSettingsMismatchError ||
        error instanceof BaselineDatasetMissingError ||
        error instanceof NoComparableCasesError;
      const unusable = error instanceof BaselineMissingError || error instanceof BaselineUnreadableError || error instanceof BaselineInvalidError;
      if (!refused && !unusable) throw error;

      process.stdout.write(`${comparisonRenderer.refusalNotice(error.message)}\n`);
      return { section: `\n${comparisonRenderer.refusalSummary(error.message)}`, failed: unusable };
    }
  }

  private shardReports(shardsDir: string): EvalReport[] {
    if (!existsSync(shardsDir)) throw new NoShardReportsError({ directory: shardsDir });

    const files = readdirSync(shardsDir, { recursive: true, encoding: "utf8" })
      .filter((entry) => basename(entry) === "eval-report.json")
      .sort();
    if (files.length === 0) throw new NoShardReportsError({ directory: shardsDir });

    return files.map((file) => {
      const path = join(shardsDir, file);
      const parsed = EvalReportJsonSchema.safeParse(readFileSync(path, "utf8"));
      if (!parsed.success) throw new ShardReportInvalidError({ path, detail: z.prettifyError(parsed.error) });

      return parsed.data;
    });
  }

  private report(merged: MergedRun, outDir: string): number {
    const { truncated, stopReason } = merged.report.meta;
    const state = truncated ? `TRUNCATED (${stopReason ?? "unknown"})` : "complete";
    if (truncated) process.stdout.write(`::warning title=Evaluation truncated::stopped at ${stopReason ?? "unknown"}; the figures are partial\n`);
    process.stdout.write(`Merged ${merged.receivedShards} shards (${merged.missingShards} missing), ${merged.report.cases.length} runs, ${merged.report.invalidRuns} invalid, ${state}. Metrics: ${join(outDir, "metrics.json")}\n`);

    return merged.missingShards > 0 || stopReason === "usage-limit" || stopReason === "interrupted" ? 1 : 0;
  }
}
