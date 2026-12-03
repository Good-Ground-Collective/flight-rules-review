/** One case's recall in the run, beside the baseline's. */
export interface CaseComparison {
  caseId: string;
  baselineRecall: number;
  runRecall: number;
  /** The run's recall minus the baseline's. */
  delta: number;
}

/** Why a case selected in the run is left out of the comparison. */
export interface SkippedCase {
  caseId: string;
  reason: "no valid scored run" | "not in the baseline";
}

/** The run's recall on the cases it shares with the baseline, for one dataset. */
export interface DatasetComparison {
  dataset: string;
  cases: CaseComparison[];
  skipped: SkippedCase[];
  baselineRecall: number;
  runRecall: number;
  delta: number;
  baselineSd?: number;
  baselineRepeats?: number;
}

/** A run compared with a baseline that the same judge scored. */
export interface BaselineComparison {
  judgeModel: string;
  judgePromptSha256: string;
  datasets: DatasetComparison[];
}
