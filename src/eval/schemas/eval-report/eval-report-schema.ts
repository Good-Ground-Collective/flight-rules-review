import { z } from "zod";
import type { EvalReport } from "#src/eval/models/eval-report/eval-report.js";

/**
 * The report as `eval-report.json` holds it: other tools read the file, so its keys are snake_case. A run whose cost or
 * duration is unknown has no `cost_usd` or `duration_ms` in its score, and `meta.model` is absent for reviewers that run no model.
 */
export const EvalReportWireSchema = z
  .custom<EvalReport>((value) => typeof value === "object" && value !== null)
  .transform((report) => ({
    cases: report.cases.map((run) => ({
      dataset: run.dataset,
      case_id: run.caseId,
      run: run.run,
      reviewer: run.reviewer,
      valid: run.valid,
      problems: run.problems,
      usage_limit:
        run.usageLimit === undefined
          ? undefined
          : { resets_at: run.usageLimit.resetsAt?.toISOString(), reset_text: run.usageLimit.resetText, limit_type: run.usageLimit.limitType },
      proposed_outcome: run.proposedOutcome,
      score:
        run.score === undefined
          ? undefined
          : {
              ...run.score,
              cost_usd: run.costUnknown === true ? undefined : run.score.cost_usd,
              duration_ms: run.durationUnknown === true ? undefined : run.score.duration_ms,
            },
    })),
    aggregate: report.aggregate,
    noise_floor: report.noiseFloor.map((floor) => ({
      dataset: floor.dataset,
      repeats: floor.repeats,
      recall: floor.recall,
      mean_case_sd: floor.meanCaseSd,
    })),
    invalid_runs: report.invalidRuns,
    meta: {
      reviewer: report.meta.reviewer,
      model: report.meta.model,
      judge_model: report.meta.judgeModel,
      judge_prompt_sha256: report.meta.judgePromptSha256,
      reviewer_prompt_sha256: report.meta.reviewerPromptSha256,
      claude_code_version: report.meta.claudeCodeVersion,
      require_file_coverage: report.meta.requireFileCoverage,
      ensemble_lenses: report.meta.ensembleLenses,
      lens_model: report.meta.lensModel,
      lens_max_turns: report.meta.lensMaxTurns,
      lens_template_sha256: report.meta.lensTemplateSha256,
      lens_prompt_sha256: report.meta.lensPromptSha256,
      commit: report.meta.commit,
      truncated: report.meta.truncated,
      stop_reason: report.meta.stopReason,
    },
  }));
