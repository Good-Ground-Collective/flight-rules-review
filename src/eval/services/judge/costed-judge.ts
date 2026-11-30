import type { Judge } from "@good-ground-collective/flight-rules/review/eval";

/** A package `Judge` that also reports what its calls have cost, so a run's cost cap can include judging. */
export interface CostedJudge extends Judge {
  /**
   * The total of `total_cost_usd` over every judge call so far whose result message reported one. A call that timed out
   * or printed no result message reports no cost and is not counted.
   */
  spentUsd(): number;
}
