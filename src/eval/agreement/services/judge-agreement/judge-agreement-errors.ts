/** Agreement was asked for over no pairs, where a rate is meaningless. */
export class NoRatedPairsError extends Error {
  constructor() {
    super("agreement needs at least one pair that both the human and the judge decided");
    this.name = "NoRatedPairsError";
  }
}
