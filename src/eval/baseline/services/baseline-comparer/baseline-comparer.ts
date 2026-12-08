import type { Baseline } from "#src/eval/baseline/models/baseline/baseline.js";
import type { BaselineComparison, CaseComparison, DatasetComparison, SkippedCase } from "#src/eval/baseline/models/baseline-comparison/baseline-comparison.js";
import {
  BaselineDatasetMissingError,
  EnsembleLensesMismatchError,
  FileCoverageMismatchError,
  JudgeMismatchError,
  LensSettingsMismatchError,
  NoComparableCasesError,
} from "#src/eval/baseline/services/baseline-comparer/baseline-comparer-errors.js";
import type { EvalReport } from "#src/eval/models/eval-report/eval-report.js";
import { lensPromptsKey } from "#src/eval/services/lens-prompts-key/lens-prompts-key.js";

/** Sets a run's recall beside a recorded baseline's, on the cases both scored. */
export interface BaselineComparer {
  /**
   * Compares per dataset, never blended, on the case ids the run selected: each case's mean recall in the run against
   * its mean in the baseline. Throws `JudgeMismatchError` when the judge model or judge prompt hash differs, `FileCoverageMismatchError` when the file-coverage setting differs, `EnsembleLensesMismatchError` when the lens passes differ, `LensSettingsMismatchError` when their lens model, turn budget or lens prompt hashes differ (a baseline recorded before the hashes existed is held only to its lens model and turns),
   * `BaselineDatasetMissingError` when the baseline lacks a dataset the run reviewed, and `NoComparableCasesError` when no
   * case is scored in both. Nothing is returned in those cases, so a number is never reported across judges.
   */
  compare(props: { report: EvalReport; baseline: Baseline }): BaselineComparison;
}

export class RecordedBaselineComparer implements BaselineComparer {
  compare({ report, baseline }: { report: EvalReport; baseline: Baseline }): BaselineComparison {
    const { judgeModel, judgePromptSha256 } = report.meta;
    if (judgeModel !== baseline.judgeModel || judgePromptSha256 !== baseline.judgePromptSha256) {
      throw new JudgeMismatchError({
        baselineJudge: `${baseline.judgeModel} (prompt sha256 ${baseline.judgePromptSha256})`,
        runJudge: `${judgeModel} (prompt sha256 ${judgePromptSha256})`,
      });
    }

    if (report.meta.requireFileCoverage !== baseline.requireFileCoverage)
      throw new FileCoverageMismatchError({ baselineRequired: baseline.requireFileCoverage, runRequired: report.meta.requireFileCoverage });

    const runLenses = report.meta.ensembleLenses.join(",");
    if (runLenses !== baseline.ensembleLenses.join(","))
      throw new EnsembleLensesMismatchError({ baselineLenses: baseline.ensembleLenses, runLenses: report.meta.ensembleLenses });

    const lensSettings = (meta: { lensModel?: string; lensMaxTurns?: number }): string => `${meta.lensModel ?? "not used"}, ${meta.lensMaxTurns ?? "not used"} turns`;
    if (lensSettings(report.meta) !== lensSettings(baseline))
      throw new LensSettingsMismatchError({ baselineSettings: lensSettings(baseline), runSettings: lensSettings(report.meta) });

    this.checkLensPrompts(report, baseline);

    const datasets = [...new Set(report.cases.map((entry) => entry.dataset))].sort();
    return { judgeModel, judgePromptSha256, datasets: datasets.map((dataset) => this.forDataset(dataset, report, baseline)) };
  }

  /** A baseline recorded before lens prompt hashes existed names none, so it can only be held to the settings it did record. */
  private checkLensPrompts(report: EvalReport, baseline: Baseline): void {
    if (baseline.lensTemplateSha256 === undefined && baseline.lensPromptSha256 === undefined) return;

    const [baselinePrompts, runPrompts] = [lensPromptsKey.key(baseline), lensPromptsKey.key(report.meta)];
    if (runPrompts !== baselinePrompts) throw new LensSettingsMismatchError({ baselineSettings: baselinePrompts, runSettings: runPrompts });
  }

  private forDataset(dataset: string, report: EvalReport, baseline: Baseline): DatasetComparison {
    const recorded = baseline.datasets[dataset];
    if (recorded === undefined) throw new BaselineDatasetMissingError({ dataset, known: Object.keys(baseline.datasets).sort() });

    const runRecalls = new Map((report.aggregate[dataset]?.cases ?? []).flatMap((entry) => (entry.recall === undefined ? [] : [[entry.case_id, entry.recall.mean] as const])));
    const caseIds = [...new Set(report.cases.filter((entry) => entry.dataset === dataset).map((entry) => entry.caseId))].sort();
    const cases: CaseComparison[] = [];
    const skipped: SkippedCase[] = [];
    for (const caseId of caseIds) {
      const runRecall = runRecalls.get(caseId);
      const baselineRecall = recorded.caseRecalls[caseId];
      if (runRecall === undefined) skipped.push({ caseId, reason: "no valid scored run" });
      else if (baselineRecall === undefined) skipped.push({ caseId, reason: "not in the baseline" });
      else cases.push({ caseId, baselineRecall, runRecall, delta: runRecall - baselineRecall });
    }
    if (cases.length === 0) throw new NoComparableCasesError({ dataset });

    const baselineRecall = this.mean(cases.map((entry) => entry.baselineRecall));
    const runRecall = this.mean(cases.map((entry) => entry.runRecall));
    return {
      dataset,
      cases,
      skipped,
      baselineRecall,
      runRecall,
      delta: runRecall - baselineRecall,
      ...(recorded.recallSd === undefined ? {} : { baselineSd: recorded.recallSd }),
      ...(recorded.repeats === undefined ? {} : { baselineRepeats: recorded.repeats }),
    };
  }

  private mean(values: readonly number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }
}

export const baselineComparer: BaselineComparer = new RecordedBaselineComparer();
