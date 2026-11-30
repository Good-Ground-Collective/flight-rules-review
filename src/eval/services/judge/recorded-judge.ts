import type { CostedJudge } from "#src/eval/services/judge/costed-judge.js";

/** Which review a judgement belongs to. */
export interface JudgementCase {
  dataset: string;
  caseId: string;
  /** The zero-based repeat. */
  run: number;
}

/** A costed judge that files every verdict under the case and repeat being scored. */
export interface RecordedJudge extends CostedJudge {
  /** Files the verdicts that follow under this case and repeat, until the next call. */
  enterCase(origin: JudgementCase): void;
}
