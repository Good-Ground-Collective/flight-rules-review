import type { AgreementMeasure } from "#src/eval/agreement/models/agreement-measure/agreement-measure.js";
import type { RatedPair } from "#src/eval/agreement/models/rated-pair/rated-pair.js";
import { NoRatedPairsError } from "#src/eval/agreement/services/judge-agreement/judge-agreement-errors.js";

/** Measures how closely a judge's same-or-different verdicts follow a human's. */
export interface JudgeAgreement {
  /**
   * Raw agreement, Cohen's kappa and the confusion matrix over the pairs, in the order given. Kappa is undefined when
   * chance alone explains complete agreement, which is when the human and the judge each gave every pair the same
   * answer: the result then leaves `kappa` absent and the raw agreement is 1. Throws `NoRatedPairsError` for no pairs.
   */
  measure(pairs: readonly RatedPair[]): AgreementMeasure;
}

export class CohenJudgeAgreement implements JudgeAgreement {
  measure(pairs: readonly RatedPair[]): AgreementMeasure {
    if (pairs.length === 0) throw new NoRatedPairsError();

    const confusion = {
      sameSame: pairs.filter((pair) => pair.humanSame && pair.judgeSame).length,
      sameDifferent: pairs.filter((pair) => pair.humanSame && !pair.judgeSame).length,
      differentSame: pairs.filter((pair) => !pair.humanSame && pair.judgeSame).length,
      differentDifferent: pairs.filter((pair) => !pair.humanSame && !pair.judgeSame).length,
    };
    const total = pairs.length;
    const agreed = confusion.sameSame + confusion.differentDifferent;

    const humanSame = confusion.sameSame + confusion.sameDifferent;
    const judgeSame = confusion.sameSame + confusion.differentSame;
    const chancePairs = humanSame * judgeSame + (total - humanSame) * (total - judgeSame);
    const rawAgreement = agreed / total;

    return {
      pairs: total,
      agreed,
      rawAgreement,
      kappa: chancePairs === total * total ? undefined : (rawAgreement - chancePairs / (total * total)) / (1 - chancePairs / (total * total)),
      confusion,
      disagreements: pairs.filter((pair) => pair.humanSame !== pair.judgeSame),
    };
  }
}

export const judgeAgreement: JudgeAgreement = new CohenJudgeAgreement();
