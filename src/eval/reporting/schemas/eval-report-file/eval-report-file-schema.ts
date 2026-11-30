import type { AggregateReport, CaseScore } from "@good-ground-collective/flight-rules/review/eval";
import { z } from "zod";
import type { EvalReport } from "#src/eval/models/eval-report/eval-report.js";

const CaseScoreSchema = z.custom<CaseScore>((value) => typeof value === "object" && value !== null);
const AggregateReportSchema = z.custom<AggregateReport>((value) => typeof value === "object" && value !== null);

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
    score: CaseScoreSchema.optional(),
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
    ...(run.score === undefined ? {} : { score: run.score }),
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
    model: z.string(),
    judge_model: z.string(),
    judge_prompt_sha256: z.string(),
    reviewer_prompt_sha256: z.string(),
    claude_code_version: z.string(),
    commit: z.string(),
    truncated: z.boolean(),
    stop_reason: z.enum(["cost-cap", "usage-limit", "missing-shards"]).optional(),
  })
  .transform((meta) => ({
    reviewer: meta.reviewer,
    model: meta.model,
    judgeModel: meta.judge_model,
    judgePromptSha256: meta.judge_prompt_sha256,
    reviewerPromptSha256: meta.reviewer_prompt_sha256,
    claudeCodeVersion: meta.claude_code_version,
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
export const EvalReportJsonSchema = z
  .string()
  .transform((text, context) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      context.issues.push({ code: "custom", message: "eval-report.json is not valid JSON", input: text });
      return z.NEVER;
    }
  })
  .pipe(EvalReportFileSchema);
