import { z } from "zod";
import type { DatasetAggregate, EvalReport } from "#src/eval/models/eval-report/eval-report.js";
import { jsonTextSchema } from "#src/eval/schemas/json-text/json-text-schema.js";

const CaseScoreFileSchema = z.object({
  dataset: z.string(),
  case_id: z.string(),
  exhaustive: z.boolean(),
  issue_count: z.number().int().min(0),
  matches: z.array(z.object({ issue_id: z.string(), finding_index: z.number().int().min(0), reason: z.string() })),
  missed_issue_ids: z.array(z.string()),
  unmatched_finding_indexes: z.array(z.number().int().min(0)),
  recall: z.number().min(0).max(1).optional(),
  precision: z.number().min(0).max(1).optional(),
  cost_usd: z.number().nonnegative().optional().describe("Absent when the run's cost is unknown."),
  duration_ms: z.number().nonnegative().optional().describe("Absent when the run's duration is unknown."),
});
const AggregateReportSchema = z.custom<DatasetAggregate>((value) => typeof value === "object" && value !== null);

const UsageLimitFileSchema = z
  .object({
    resets_at: z.iso.datetime().optional(),
    reset_text: z.string().optional(),
    limit_type: z.string().optional(),
  })
  .transform((limit) => ({
    ...(limit.resets_at === undefined ? {} : { resetsAt: new Date(limit.resets_at) }),
    ...(limit.reset_text === undefined ? {} : { resetText: limit.reset_text }),
    ...(limit.limit_type === undefined ? {} : { limitType: limit.limit_type }),
  }));

const CaseRunFileSchema = z
  .object({
    dataset: z.string(),
    case_id: z.string(),
    run: z.number().int().min(0),
    reviewer: z.string(),
    valid: z.boolean(),
    problems: z.array(z.string()),
    usage_limit: UsageLimitFileSchema.optional(),
    proposed_outcome: z.string().optional(),
    score: CaseScoreFileSchema.optional(),
  })
  .transform((run) => ({
    dataset: run.dataset,
    caseId: run.case_id,
    run: run.run,
    reviewer: run.reviewer,
    valid: run.valid,
    problems: run.problems,
    ...(run.usage_limit === undefined ? {} : { usageLimit: run.usage_limit }),
    ...(run.proposed_outcome === undefined ? {} : { proposedOutcome: run.proposed_outcome }),
    ...(run.score === undefined
      ? {}
      : {
          score: { ...run.score, cost_usd: run.score.cost_usd ?? 0, duration_ms: run.score.duration_ms ?? 0 },
          ...(run.score.cost_usd === undefined ? { costUnknown: true } : {}),
          ...(run.score.duration_ms === undefined ? { durationUnknown: true } : {}),
        }),
  }));

const NoiseFloorFileSchema = z
  .object({
    dataset: z.string(),
    repeats: z.number().int().positive(),
    recall: z.object({ mean: z.number(), sd: z.number().optional(), min: z.number(), max: z.number() }),
    mean_case_sd: z.number().optional(),
  })
  .transform((floor) => ({
    dataset: floor.dataset,
    repeats: floor.repeats,
    recall: floor.recall,
    ...(floor.mean_case_sd === undefined ? {} : { meanCaseSd: floor.mean_case_sd }),
  }));

const MetaFileSchema = z
  .object({
    reviewer: z.string(),
    model: z.string().optional(),
    judge_model: z.string(),
    judge_prompt_sha256: z.string(),
    reviewer_prompt_sha256: z.string(),
    claude_code_version: z.string(),
    require_file_coverage: z.boolean(),
    ensemble_lenses: z.array(z.string()),
    lens_model: z.string().optional().describe("Absent when the run had no lens passes."),
    lens_max_turns: z.number().int().positive().optional().describe("Absent when the run had no lens passes."),
    lens_template_sha256: z.string().optional().describe("The sha256 of the shared lens template `prompts/lens.md`. Absent when the run had no lens passes."),
    lens_prompt_sha256: z.record(z.string(), z.string()).optional().describe("Lens name to the sha256 of its addendum `prompts/lenses/<lens>.md`. Absent when the run had no lens passes."),
    commit: z.string(),
    truncated: z.boolean(),
    stop_reason: z.enum(["cost-cap", "usage-limit", "missing-shards", "interrupted"]).optional(),
  })
  .transform((meta) => ({
    reviewer: meta.reviewer,
    ...(meta.model === undefined ? {} : { model: meta.model }),
    judgeModel: meta.judge_model,
    judgePromptSha256: meta.judge_prompt_sha256,
    reviewerPromptSha256: meta.reviewer_prompt_sha256,
    claudeCodeVersion: meta.claude_code_version,
    requireFileCoverage: meta.require_file_coverage,
    ensembleLenses: meta.ensemble_lenses,
    ...(meta.lens_model === undefined ? {} : { lensModel: meta.lens_model }),
    ...(meta.lens_max_turns === undefined ? {} : { lensMaxTurns: meta.lens_max_turns }),
    ...(meta.lens_template_sha256 === undefined ? {} : { lensTemplateSha256: meta.lens_template_sha256 }),
    ...(meta.lens_prompt_sha256 === undefined ? {} : { lensPromptSha256: meta.lens_prompt_sha256 }),
    commit: meta.commit,
    truncated: meta.truncated,
    ...(meta.stop_reason === undefined ? {} : { stopReason: meta.stop_reason }),
  }));

/** The parsed contents of an `eval-report.json`, mapped from its snake_case keys; the inverse of `EvalReportWireSchema`. */
export const EvalReportFileSchema = z
  .object({
    cases: z.array(CaseRunFileSchema),
    aggregate: z.record(z.string(), AggregateReportSchema),
    noise_floor: z.array(NoiseFloorFileSchema),
    invalid_runs: z.number().int().min(0),
    meta: MetaFileSchema,
  })
  .transform(
    (file): EvalReport => ({
      cases: file.cases,
      aggregate: file.aggregate,
      noiseFloor: file.noise_floor,
      invalidRuns: file.invalid_runs,
      meta: file.meta,
    }),
  );

/** The text of an `eval-report.json` file, parsed as JSON and then as a report. */
export const EvalReportJsonSchema = jsonTextSchema("eval report").pipe(EvalReportFileSchema);
