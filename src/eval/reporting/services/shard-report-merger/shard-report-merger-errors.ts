import { z } from "zod";

const NoShardReportsErrorPropsSchema = z.object({ directory: z.string() });
export type NoShardReportsErrorProps = z.input<typeof NoShardReportsErrorPropsSchema>;

/** Nothing was found to merge, so there is no run to report on. */
export class NoShardReportsError extends Error {
  constructor(props: NoShardReportsErrorProps) {
    const { directory } = NoShardReportsErrorPropsSchema.parse(props);
    super(`no eval-report.json found under ${directory}`);
    this.name = "NoShardReportsError";
  }
}

const ShardReportInvalidErrorPropsSchema = z.object({ path: z.string(), detail: z.string() });
export type ShardReportInvalidErrorProps = z.input<typeof ShardReportInvalidErrorPropsSchema>;

/** A shard's eval-report.json is not JSON or not an eval report, so the run cannot be merged. */
export class ShardReportInvalidError extends Error {
  constructor(props: ShardReportInvalidErrorProps) {
    const { path, detail } = ShardReportInvalidErrorPropsSchema.parse(props);
    super(`the shard report ${path} is not a valid eval report: ${detail}`);
    this.name = "ShardReportInvalidError";
  }
}

const ShardConfigurationMismatchErrorPropsSchema = z.object({ field: z.string(), values: z.array(z.string()) });
export type ShardConfigurationMismatchErrorProps = z.input<typeof ShardConfigurationMismatchErrorPropsSchema>;

/** Shards that ran with a different model, judge, prompt, Claude Code version, file-coverage setting, lens passes, lens model, lens turn budget or commit are not one run and are never merged. */
export class ShardConfigurationMismatchError extends Error {
  constructor(props: ShardConfigurationMismatchErrorProps) {
    const { field, values } = ShardConfigurationMismatchErrorPropsSchema.parse(props);
    super(`shards disagree on ${field}: ${values.join(", ")}`);
    this.name = "ShardConfigurationMismatchError";
  }
}

const DuplicateShardRunErrorPropsSchema = z.object({ dataset: z.string(), caseId: z.string(), run: z.number() });
export type DuplicateShardRunErrorProps = z.input<typeof DuplicateShardRunErrorPropsSchema>;

/** Two shards reviewed the same case at the same repeat, which would count it twice. */
export class DuplicateShardRunError extends Error {
  constructor(props: DuplicateShardRunErrorProps) {
    const { dataset, caseId, run } = DuplicateShardRunErrorPropsSchema.parse(props);
    super(`more than one shard reviewed ${dataset}/${caseId} at repeat ${run}`);
    this.name = "DuplicateShardRunError";
  }
}
