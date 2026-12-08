import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { reviewerPrompt } from "#src/action-steps/services/prompt-rendering/reviewer-prompt.js";
import type { EvalInput } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import type { EvalReport, EvalReportMeta } from "#src/eval/models/eval-report/eval-report.js";
import { CachedClonePlantedCaseBuilder } from "#src/eval/services/case-builder/planted-case-builder.js";
import { GitCaseContextGatherer } from "#src/eval/services/case-gathering/case-context-gatherer.js";
import { DirectoryCaseStore } from "#src/eval/services/case-store/case-store.js";
import { ExecFileClaudeProcess } from "#src/eval/services/claude-process/claude-process.js";
import { ClaudeCliSession } from "#src/eval/services/claude-session/claude-cli-session.js";
import { OfflineEvalRunner } from "#src/eval/services/eval-runner/offline-eval-runner.js";
import { ClaudeCliJudge } from "#src/eval/services/judge/claude-cli-judge.js";
import { RecordingJudge } from "#src/eval/services/judge/recording-judge.js";
import { promptDigest } from "#src/eval/services/prompt-digest/prompt-digest.js";
import { ClaudeReviewSource } from "#src/eval/services/review-sources/claude-review-source.js";
import { EmptyReviewSource } from "#src/eval/services/review-sources/empty-review-source.js";
import { OracleReviewSource } from "#src/eval/services/review-sources/oracle-review-source.js";
import type { ReviewSource } from "#src/eval/services/review-sources/review-source.js";
import { LocalWorkspaceGit } from "#src/pull-request/services/workspace-git/workspace-git.js";

const EnvironmentEvalCommandPropsSchema = z.object({
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where the evaluation's inputs come from."),
});
export type EnvironmentEvalCommandProps = z.input<typeof EnvironmentEvalCommandPropsSchema>;

/** One mode of the evaluation, run as a process. */
export interface EvalCommand {
  /**
   * The process exit code: 1 when the run is incomplete for a reason that invalidates its numbers, or when every run it
   * made is invalid, otherwise 0 once its output is written.
   */
  run(): Promise<number>;
}

/**
 * The `run` mode: reads the inputs, reviews every selected case and writes `eval-report.json`, which the runner saves
 * after every case so a run that is cancelled leaves a partial report marked interrupted.
 */
export class EnvironmentEvalCommand implements EvalCommand {
  private readonly props: z.output<typeof EnvironmentEvalCommandPropsSchema>;

  constructor(props: EnvironmentEvalCommandProps) {
    this.props = EnvironmentEvalCommandPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    const input = this.props.environment.evalInput();
    const outDir = resolve(input.EVAL_OUT_DIR);
    const kitHome = resolve(input.KIT_HOME);
    const claudeBin = input.EVAL_CLAUDE_BIN;
    const reportFile = join(outDir, "eval-report.json");
    mkdirSync(outDir, { recursive: true });

    const store = new DirectoryCaseStore({ directory: resolve(input.EVAL_CASES_DIR) });
    const claudeVersion = (await new ExecFileClaudeProcess({ claudeBin }).run({ args: ["--version"], stdin: "", timeoutMs: 30_000 })).stdout.trim();
    const runner = new OfflineEvalRunner({
      store,
      builder: new CachedClonePlantedCaseBuilder({ store, cacheDir: resolve(input.EVAL_CACHE_DIR), gitPassthrough: { PATH: input.PATH, HOME: input.HOME } }),
      gatherer: new GitCaseContextGatherer({
        kitHome,
        outDir,
        contextPath: input.EVAL_CONTEXT_PATH,
        maxChangedLines: input.EVAL_MAX_CHANGED_LINES,
        requireFileCoverage: input.EVAL_REQUIRE_FILE_COVERAGE,
        passSettings: {
          model: input.EVAL_MODEL,
          maxTurns: input.EVAL_MAX_TURNS,
          lenses: input.EVAL_ENSEMBLE_LENSES,
          lensModel: input.EVAL_LENS_MODEL,
          lensMaxTurns: input.EVAL_LENS_MAX_TURNS,
        },
      }),
      source: this.source(input, outDir),
      judge: new RecordingJudge({
        judge: new ClaudeCliJudge({ claudeBin, model: input.EVAL_JUDGE_MODEL, kitHome }),
        file: join(outDir, "judgements.jsonl"),
        judgeModel: input.EVAL_JUDGE_MODEL,
        judgePromptSha256: promptDigest.sha256(join(kitHome, "prompts", "judge.md")),
      }),
      lineWindow: input.EVAL_LINE_WINDOW,
      runs: input.EVAL_REPEAT_INDEX === undefined ? Array.from({ length: input.EVAL_REPEATS }, (_, run) => run) : [input.EVAL_REPEAT_INDEX],
      caseIds: input.EVAL_CASE_IDS,
      caseLimit: input.EVAL_CASE_LIMIT,
      costCapUsd: input.EVAL_COST_CAP_USD,
      reportFile,
      meta: {
        reviewer: input.EVAL_REVIEWER,
        ...(input.EVAL_REVIEWER === "claude" ? { model: input.EVAL_MODEL } : {}),
        judgeModel: input.EVAL_JUDGE_MODEL,
        judgePromptSha256: promptDigest.sha256(join(kitHome, "prompts", "judge.md")),
        reviewerPromptSha256: promptDigest.sha256(reviewerPrompt.promptFiles(kitHome).reviewer),
        claudeCodeVersion: claudeVersion,
        requireFileCoverage: input.EVAL_REQUIRE_FILE_COVERAGE,
        ...this.lensMeta(input, kitHome),
        commit: new LocalWorkspaceGit({ cwd: process.cwd() }).run(["rev-parse", "HEAD"]),
      },
    });

    const report = await runner.run();
    process.stdout.write(this.summary(report, reportFile));

    const everyRunInvalid = report.cases.length > 0 && report.invalidRuns === report.cases.length;
    return report.meta.stopReason === "usage-limit" || everyRunInvalid ? 1 : 0;
  }

  private lensMeta(input: EvalInput, kitHome: string): Pick<EvalReportMeta, "ensembleLenses" | "lensModel" | "lensMaxTurns" | "lensTemplateSha256" | "lensPromptSha256"> {
    if (input.EVAL_REVIEWER !== "claude" || input.EVAL_ENSEMBLE_LENSES.length === 0) return { ensembleLenses: [] };

    const files = reviewerPrompt.promptFiles(kitHome);
    return {
      ensembleLenses: input.EVAL_ENSEMBLE_LENSES,
      lensModel: input.EVAL_LENS_MODEL ?? input.EVAL_MODEL,
      lensMaxTurns: input.EVAL_LENS_MAX_TURNS ?? input.EVAL_MAX_TURNS,
      lensTemplateSha256: promptDigest.sha256(files.lensTemplate),
      lensPromptSha256: Object.fromEntries(input.EVAL_ENSEMBLE_LENSES.map((lens) => [lens, promptDigest.sha256(files.lensFocus(lens))])),
    };
  }

  private source(input: EvalInput, outDir: string): ReviewSource {
    if (input.EVAL_REVIEWER === "oracle") return new OracleReviewSource();
    if (input.EVAL_REVIEWER === "empty") return new EmptyReviewSource();

    return new ClaudeReviewSource({
      session: new ClaudeCliSession({
        claudeBin: input.EVAL_CLAUDE_BIN,
        timeoutMs: input.EVAL_SESSION_TIMEOUT_SECONDS * 1000,
        outDir,
      }),
    });
  }

  private summary(report: EvalReport, file: string): string {
    const reasons = report.meta.stopReason === undefined ? "" : ` (stopped: ${report.meta.stopReason})`;
    return `Reviewed ${report.cases.length} runs, ${report.invalidRuns} invalid${reasons}. Report: ${file}\n`;
  }
}
