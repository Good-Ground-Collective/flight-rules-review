import { z } from "zod";

/** The counts of a confusion matrix, human first, then judge. */
export const ConfusionObjectSchema = z.object({ sameSame: z.number(), sameDifferent: z.number(), differentSame: z.number(), differentDifferent: z.number() });

/** A confusion matrix as it appears in a result file. */
export const ConfusionWireSchema = ConfusionObjectSchema.transform((confusion) => ({
  human_same_judge_same: confusion.sameSame,
  human_same_judge_different: confusion.sameDifferent,
  human_different_judge_same: confusion.differentSame,
  human_different_judge_different: confusion.differentDifferent,
}));
