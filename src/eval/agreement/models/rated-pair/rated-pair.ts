/** One pair that both a human and the judge decided. */
export interface RatedPair {
  pairId: string;
  humanSame: boolean;
  judgeSame: boolean;
}
