import type { JudgementRecord } from "#src/eval/agreement/schemas/judgement-record/judgement-record-schema.js";

/** A pair drawn for labelling, with the judgement that was recorded for it. */
export interface SampledPair {
  pairId: string;
  record: JudgementRecord;
  /** Same path, within the line window, yet judged a different defect: the pairs a lenient judge gets wrong. */
  hard: boolean;
}
