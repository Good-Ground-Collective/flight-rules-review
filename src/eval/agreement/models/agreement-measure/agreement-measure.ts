import type { RatedPair } from "#src/eval/agreement/models/rated-pair/rated-pair.js";

/** How the human and the judge decided the pairs they both rated: each count is named human first, then judge. */
export interface ConfusionMatrix {
  sameSame: number;
  sameDifferent: number;
  differentSame: number;
  differentDifferent: number;
}

/** How closely a judge follows a human over a set of pairs. */
export interface AgreementMeasure {
  pairs: number;
  agreed: number;
  /** The share of pairs both decided alike. */
  rawAgreement: number;
  /** Cohen's kappa; absent when chance alone explains complete agreement, which leaves it undefined. */
  kappa: number | undefined;
  confusion: ConfusionMatrix;
  /** The pairs the human and the judge decided differently, in the order they were rated. */
  disagreements: RatedPair[];
}
