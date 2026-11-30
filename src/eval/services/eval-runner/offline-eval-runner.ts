import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { ReviewEvalScorer } from "@good-ground-collective/flight-rules/review/eval";
import { z } from "zod";
import type { BuiltCase } from "#src/eval/models/built-case/built-case.js";
import type { EvalCaseRun, EvalReport, EvalReportMeta, EvalStopReason } from "#src/eval/models/eval-report/eval-report.js";
import { EvalReportWireSchema } from "#src/eval/schemas/eval-report/eval-report-schema.js";
import { reportAssembler } from "#src/eval/reporting/services/report-assembler/report-assembler.js";
import type { PlantedCaseBuilder } from "#src/eval/services/case-builder/planted-case-builder.js";
import type { CaseContextGatherer } from "#src/eval/services/case-gathering/case-context-gatherer.js";
import type { CaseStore } from "#src/eval/services/case-store/case-store.js";
import type { CaseFilingJudge } from "#src/eval/services/judge/case-filing-judge.js";
import { JudgeFailedError, JudgeUsageLimitError } from "#src/eval/services/judge/judge-errors.js";
import type { ReviewSource } from "#src/eval/services/review-sources/review-source.js";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

const OfflineEvalRunnerPropsSchema = z.object({
  store: z.custom<CaseStore>((value) => typeof value === "object" && value !== null).describe("The cases to review."),
  builder: z.custom<PlantedCaseBuilder>((value) => typeof value === "object" && value !== null).describe("Rebuilds each case's head."),
  gatherer: z.custom<CaseContextGatherer>((value) => typeof value === "object" && value !== null).describe("Writes each review's context from git."),
  source: z.custom<ReviewSource>((value) => typeof value === "object" && value !== null).describe("Who reviews each case."),
  judge: z.custom<CaseFilingJudge>((value) => typeof value === "object" && value !== null).describe("Decides whether a finding describes a planted issue, filing each verdict under the case being scored."),
  lineWindow: z.number().int().min(0).describe("How close to an issue a finding must anchor to be offered to the judge."),
  runs: z.array(z.number().int().min(0)).min(1).describe("The zero-based repeats to run, in order."),
  caseIds: z.array(z.string().min(1)).min(1).optional().describe("Reviews exactly these cases, in this order, instead of every case in the store."),
  caseLimit: z.number().int().positive().optional().describe("Reviews only the first N of the selected cases."),
  costCapUsd: z
    .number()
    .positive()
    .optional()
    .describe("No new review starts once the sessions and judge calls so far have cost this much. A session that timed out or ended with no result message reports no cost and is not counted."),
  reportFile: z
    .string()
    .min(1)
    .optional()
    .describe("Where the report is saved after every case and again at the end, so a run that is cancelled or times out leaves a partial report marked interrupted."),
  meta: z.custom<Omit<EvalReportMeta, "truncated" | "stopReason">>((value) => typeof value === "object" && value !== null).describe("What the run was configured with."),
});
export type OfflineEvalRunnerProps = z.input<typeof OfflineEvalRunnerPropsSchema>;

/** Reviews planted cases offline and scores the reviews; nothing is posted and no GitHub client exists. */
export interface EvalRunner {
  /** Cases are reviewed one repeat at a time, so a truncated run has complete repeats to compare and at most one incomplete repeat, which the noise floor ignores. */
  run(): Promise<EvalReport>;
}

/**
 * Per case and repeat: build the case at its recorded head, gather its context, obtain a review, then score it with the
 * judge. A review that cannot be validated, and a run that Claude refused for usage, are reported as invalid and never
 * scored as an empty review. A usage limit also stops the run; so does reaching the cost cap, and either marks the report truncated.
 * The cap counts the reported cost of every session, valid or invalid, plus the judge's reported cost. A session that timed out or
 * ended with no result message reports no cost, so that cost is unknown and is not counted. A valid run whose result message
 * reports no cost or no duration is flagged unknown rather than recorded as zero.
 * Repeats run in order, so a stopped run ends partway through its last repeat; the noise floor leaves that incomplete repeat out.
 */
export class OfflineEvalRunner implements EvalRunner {
  private readonly props: z.output<typeof OfflineEvalRunnerPropsSchema>;
  private readonly scorer: ReviewEvalScorer;
  private readonly built = new Map<string, BuiltCase>();

  constructor(props: OfflineEvalRunnerProps) {
    this.props = OfflineEvalRunnerPropsSchema.parse(props);
    this.scorer = new ReviewEvalScorer({ judge: this.props.judge, lineWindow: this.props.lineWindow });
  }

  async run(): Promise<EvalReport> {
    const caseIds = (this.props.caseIds ?? this.props.store.ids()).slice(0, this.props.caseLimit);
    const cases: EvalCaseRun[] = [];
    let costUsd = 0;
    let stopReason: EvalStopReason | undefined;

    for (const run of this.props.runs) {
      for (const caseId of caseIds) {
        if (stopReason === undefined && this.props.costCapUsd !== undefined && costUsd + this.props.judge.spentUsd() >= this.props.costCapUsd) stopReason = "cost-cap";
        if (stopReason !== undefined) break;

        const outcome = await this.review(caseId, run);
        cases.push(outcome.entry);
        costUsd += outcome.costUsd;
        if (outcome.entry.usageLimit !== undefined) stopReason = "usage-limit";
        if (stopReason === undefined) this.save(reportAssembler.assemble({ cases, meta: this.props.meta, stopReason: "interrupted" }));
      }
      if (stopReason !== undefined) break;
    }

    const report = reportAssembler.assemble({ cases, meta: this.props.meta, stopReason });
    this.save(report);
    return report;
  }

  private save(report: EvalReport): void {
    const { reportFile } = this.props;
    if (reportFile === undefined) return;

    mkdirSync(dirname(reportFile), { recursive: true });
    const partial = `${reportFile}.partial`;
    writeFileSync(partial, `${JSON.stringify(EvalReportWireSchema.parse(report), null, 2)}\n`);
    renameSync(partial, reportFile);
  }

  private async review(caseId: string, run: number): Promise<{ entry: EvalCaseRun; costUsd: number }> {
    const plantedCase = this.props.store.load(caseId);
    const built = this.built.get(caseId) ?? this.props.builder.build(caseId);
    this.built.set(caseId, built);
    const base = { dataset: plantedCase.eval.dataset, caseId, run, reviewer: this.props.source.reviewer };

    const gathered = this.props.gatherer.gather({ plantedCase, built, run });
    if (gathered.incompleteReason !== "") return { entry: { ...base, valid: false, problems: [gathered.incompleteReason] }, costUsd: 0 };

    const attempt = await this.props.source.obtain({ plantedCase, built, gathered, run });
    if (!attempt.valid) return { entry: this.invalid(base, attempt.problems, attempt.usageLimit), costUsd: attempt.costUsd ?? 0 };

    this.props.judge.enterCase({ dataset: base.dataset, caseId, run });

    try {
      const score = await this.scorer.score(plantedCase.eval, attempt.review, { cost_usd: attempt.costUsd ?? 0, duration_ms: attempt.durationMs ?? 0 });
      this.props.judge.commitCase();
      return { entry: { ...base, valid: true, problems: [], ...this.unknownFlags(attempt), proposedOutcome: attempt.review.outcome, score }, costUsd: attempt.costUsd ?? 0 };
    } catch (error) {
      if (error instanceof JudgeUsageLimitError) return { entry: this.invalid(base, [error.message], error.usageLimit), costUsd: attempt.costUsd ?? 0 };
      if (error instanceof JudgeFailedError) return { entry: this.invalid(base, [error.message], undefined), costUsd: attempt.costUsd ?? 0 };
      throw error;
    }
  }

  private unknownFlags(attempt: { costUsd?: number; durationMs?: number }): Pick<EvalCaseRun, "costUnknown" | "durationUnknown"> {
    return {
      ...(attempt.costUsd === undefined ? { costUnknown: true } : {}),
      ...(attempt.durationMs === undefined ? { durationUnknown: true } : {}),
    };
  }

  private invalid(base: Pick<EvalCaseRun, "dataset" | "caseId" | "run" | "reviewer">, problems: string[], usageLimit: UsageLimit | undefined): EvalCaseRun {
    if (usageLimit === undefined) return { ...base, valid: false, problems };

    return {
      ...base,
      valid: false,
      problems,
      usageLimit,
    };
  }
}
