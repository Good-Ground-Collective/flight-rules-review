import type { HistoricGather } from "#src/action-steps/models/historic-gather/historic-gather.js";
import type { BuiltCase } from "#src/eval/models/built-case/built-case.js";
import type { ReviewAttempt } from "#src/eval/models/review-attempt/review-attempt.js";
import type { PlantedCase } from "#src/eval/schemas/planted-case/planted-case-schema.js";

export interface ReviewSourceRequest {
  plantedCase: PlantedCase;
  built: BuiltCase;
  gathered: HistoricGather;
  /** The zero-based repeat. */
  run: number;
}

/** Whoever reviews a planted case: Claude, or a stand-in that fixes the best and worst scores a review could get. */
export interface ReviewSource {
  /** The name this source's runs carry in the report. */
  readonly reviewer: string;
  obtain(request: ReviewSourceRequest): Promise<ReviewAttempt>;
}
