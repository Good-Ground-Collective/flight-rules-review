import type { LabelPair } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";

/** A pair a human has answered. */
export type LabelledPair = LabelPair & { humanSame: boolean };
