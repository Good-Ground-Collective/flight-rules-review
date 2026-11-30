import type { CostedJudge } from "#src/eval/services/judge/costed-judge.js";

/** Which review a judgement belongs to. */
export interface JudgementCase {
  dataset: string;
  caseId: string;
  /** The zero-based repeat. */
  run: number;
}

/** A costed judge that files every verdict under the case and repeat being scored. */
export interface CaseFilingJudge extends CostedJudge {
  /**
   * Files the verdicts that follow under this case and repeat, until the next call. Verdicts of the previous case that
   * were never committed are dropped.
   */
  enterCase(origin: JudgementCase): void;

  /** Keeps the verdicts given since `enterCase`: the run they belong to was scored, so none of them is from an invalidated run. */
  commitCase(): void;
}
