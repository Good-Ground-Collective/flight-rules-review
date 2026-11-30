import type { LabelledPair } from "#src/eval/agreement/models/labelled-pair/labelled-pair.js";
import { LabelPairSchema } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { UnlabelledPairsError } from "#src/eval/agreement/services/labelled-pairs/labelled-pairs-errors.js";

/** Reads a labels file that must be complete. */
export interface LabelledPairs {
  /** Every pair in the file, in file order. Throws `UnlabelledPairsError` naming each pair whose `human_same` is still null. */
  load(path: string): LabelledPair[];
}

export class FileLabelledPairs implements LabelledPairs {
  load(path: string): LabelledPair[] {
    const pairs = jsonlFile.read(path, LabelPairSchema);

    const unlabelled = pairs.filter((pair) => pair.humanSame === null).map((pair) => pair.pairId);
    if (unlabelled.length > 0) throw new UnlabelledPairsError({ path, pairIds: unlabelled });

    return pairs.flatMap((pair) => (pair.humanSame === null ? [] : [{ ...pair, humanSame: pair.humanSame }]));
  }
}

export const labelledPairs: LabelledPairs = new FileLabelledPairs();
