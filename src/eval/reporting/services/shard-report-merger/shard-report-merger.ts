import { z } from "zod";
import type { EvalCaseRun, EvalReport, EvalReportMeta, EvalStopReason } from "#src/eval/models/eval-report/eval-report.js";
import { reportAssembler } from "#src/eval/reporting/services/report-assembler/report-assembler.js";
import {
  DuplicateShardRunError,
  ShardConfigurationMismatchError,
} from "#src/eval/reporting/services/shard-report-merger/shard-report-merger-errors.js";

const ShardMergeRequestSchema = z.object({
  reports: z.array(z.custom<EvalReport>((value) => typeof value === "object" && value !== null)).min(1).describe("One report per shard that uploaded one."),
  missingShards: z.number().int().min(0).default(0).describe("How many planned shards uploaded no report."),
});
export type ShardMergeRequest = z.input<typeof ShardMergeRequestSchema>;

/** Combines the reports of the shards of one run into the report a single process would have written. */
export interface ShardReportMerger {
  /**
   * Concatenates every shard's runs and recomputes each dataset's aggregate and noise floor from them, so datasets are
   * never blended and the figures never average the shards' own aggregates. The merged report is truncated when any shard
   * was or any planned shard is missing, naming the usage limit, then missing shards, then an interrupted shard, then the cost cap. Throws
   * `ShardConfigurationMismatchError` when shards ran with different settings and `DuplicateShardRunError` when a run appears twice.
   */
  merge(request: ShardMergeRequest): EvalReport;
}

export class ConcatenatingShardReportMerger implements ShardReportMerger {
  merge(request: ShardMergeRequest): EvalReport {
    const { reports, missingShards } = ShardMergeRequestSchema.parse(request);
    const meta = {
      reviewer: this.agreedValue(reports, "reviewer"),
      model: this.agreedModel(reports),
      judgeModel: this.agreedValue(reports, "judgeModel"),
      judgePromptSha256: this.agreedValue(reports, "judgePromptSha256"),
      reviewerPromptSha256: this.agreedValue(reports, "reviewerPromptSha256"),
      claudeCodeVersion: this.agreedValue(reports, "claudeCodeVersion"),
      requireFileCoverage: this.agreedFileCoverage(reports),
      ensembleLenses: this.agreedEnsembleLenses(reports),
      ...this.agreedLensSettings(reports),
      commit: this.agreedValue(reports, "commit"),
    };

    return reportAssembler.assemble({ cases: this.mergedCases(reports), meta, stopReason: this.stopReason(reports, missingShards) });
  }

  private agreedValue(reports: readonly EvalReport[], field: Exclude<keyof EvalReportMeta, "model" | "requireFileCoverage" | "ensembleLenses" | "lensModel" | "lensMaxTurns" | "lensPromptSha256" | "truncated" | "stopReason">): string {
    const values = [...new Set(reports.map((report) => report.meta[field]))];
    if (values.length > 1) throw new ShardConfigurationMismatchError({ field, values });

    return values[0] ?? "";
  }

  private agreedFileCoverage(reports: readonly EvalReport[]): boolean {
    const values = [...new Set(reports.map((report) => report.meta.requireFileCoverage))];
    if (values.length > 1) throw new ShardConfigurationMismatchError({ field: "requireFileCoverage", values: values.map(String) });

    return values[0] ?? false;
  }

  private agreedEnsembleLenses(reports: readonly EvalReport[]): string[] {
    const settings = [...new Set(reports.map((report) => report.meta.ensembleLenses.join(",")))];
    if (settings.length > 1) throw new ShardConfigurationMismatchError({ field: "ensembleLenses", values: settings.map((lenses) => (lenses === "" ? "none" : lenses)) });

    return reports[0]?.meta.ensembleLenses ?? [];
  }

  private agreedLensSettings(reports: readonly EvalReport[]): Pick<EvalReportMeta, "lensModel" | "lensMaxTurns" | "lensPromptSha256"> {
    const models = [...new Set(reports.map((report) => report.meta.lensModel))];
    if (models.length > 1) throw new ShardConfigurationMismatchError({ field: "lensModel", values: models.map((value) => value ?? "not used") });
    const turns = [...new Set(reports.map((report) => report.meta.lensMaxTurns))];
    if (turns.length > 1) throw new ShardConfigurationMismatchError({ field: "lensMaxTurns", values: turns.map((value) => String(value ?? "not used")) });

    const digests = [...new Set(reports.map((report) => this.digestsKey(report.meta.lensPromptSha256)))];
    if (digests.length > 1) throw new ShardConfigurationMismatchError({ field: "lensPromptSha256", values: digests });

    const lensPromptSha256 = reports[0]?.meta.lensPromptSha256;
    return {
      ...(models[0] === undefined ? {} : { lensModel: models[0] }),
      ...(turns[0] === undefined ? {} : { lensMaxTurns: turns[0] }),
      ...(lensPromptSha256 === undefined ? {} : { lensPromptSha256 }),
    };
  }

  private digestsKey(digests: Record<string, string> | undefined): string {
    if (digests === undefined) return "not used";

    return Object.entries(digests)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([lens, sha256]) => `${lens}:${sha256}`)
      .join(",");
  }

  private agreedModel(reports: readonly EvalReport[]): string | undefined {
    const values = [...new Set(reports.map((report) => report.meta.model))];
    if (values.length > 1) throw new ShardConfigurationMismatchError({ field: "model", values: values.map((value) => value ?? "not used") });

    return values[0];
  }

  private mergedCases(reports: readonly EvalReport[]): EvalCaseRun[] {
    const seen = new Set<string>();
    const cases = reports.flatMap((report) => report.cases);
    for (const entry of cases) {
      const key = `${entry.dataset}\u0000${entry.caseId}\u0000${entry.run}`;
      if (seen.has(key)) throw new DuplicateShardRunError({ dataset: entry.dataset, caseId: entry.caseId, run: entry.run });
      seen.add(key);
    }

    return cases.sort((a, b) => a.run - b.run || a.dataset.localeCompare(b.dataset) || a.caseId.localeCompare(b.caseId));
  }

  private stopReason(reports: readonly EvalReport[], missingShards: number): EvalStopReason | undefined {
    const reasons = reports.flatMap((report) => (report.meta.stopReason === undefined ? [] : [report.meta.stopReason]));
    if (reasons.includes("usage-limit")) return "usage-limit";
    if (reasons.includes("missing-shards") || missingShards > 0) return "missing-shards";
    if (reasons.includes("interrupted")) return "interrupted";
    if (reasons.includes("cost-cap")) return "cost-cap";

    return undefined;
  }
}

export const shardReportMerger: ShardReportMerger = new ConcatenatingShardReportMerger();
