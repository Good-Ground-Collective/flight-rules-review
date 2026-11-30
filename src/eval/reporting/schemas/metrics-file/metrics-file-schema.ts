import { z } from "zod";
import type { MergedRun } from "#src/eval/reporting/models/merged-run/merged-run.js";
import { EvalReportWireSchema } from "#src/eval/schemas/eval-report/eval-report-schema.js";

/** A merged run as `metrics.json` holds it: the report with its snake_case keys, plus how many shards it was merged from. */
export const MetricsWireSchema = z
  .custom<MergedRun>((value) => typeof value === "object" && value !== null)
  .transform((run) => ({
    ...EvalReportWireSchema.parse(run.report),
    shards: { received: run.receivedShards, missing: run.missingShards },
  }));
