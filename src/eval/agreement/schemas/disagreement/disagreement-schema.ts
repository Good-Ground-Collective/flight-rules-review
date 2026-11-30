import { z } from "zod";

/** A pair the human and the judge decided differently. */
export const DisagreementObjectSchema = z.object({
  pairId: z.string(),
  caseId: z.string(),
  humanSame: z.boolean(),
  judgeSame: z.boolean(),
  humanNote: z.string(),
  judgeReason: z.string().optional(),
});

export type Disagreement = z.output<typeof DisagreementObjectSchema>;

/** A disagreement as it appears in a result file. */
export const DisagreementWireSchema = DisagreementObjectSchema.transform((disagreement) => ({
  pair_id: disagreement.pairId,
  case_id: disagreement.caseId,
  human_same: disagreement.humanSame,
  judge_same: disagreement.judgeSame,
  human_note: disagreement.humanNote,
  ...(disagreement.judgeReason === undefined ? {} : { judge_reason: disagreement.judgeReason }),
}));
