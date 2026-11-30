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

/** The agreement between the judge's recorded verdicts and the human labels, as `judge-agreement.json` holds it. */
export const AgreementResultWireSchema = z
  .object({
    judgeModel: z.string(),
    judgePromptSha256: z.string(),
    pairs: z.number().int(),
    agreed: z.number().int(),
    rawAgreement: z.number(),
    kappa: z.number().optional().describe("Absent from the file when kappa is undefined."),
    threshold: z.number(),
    passed: z.boolean(),
    confusion: ConfusionObjectSchema,
    disagreements: z.array(DisagreementObjectSchema),
  })
  .transform((result) => ({
    judge_model: result.judgeModel,
    judge_prompt_sha256: result.judgePromptSha256,
    pairs: result.pairs,
    agreed: result.agreed,
    raw_agreement: result.rawAgreement,
    cohen_kappa: result.kappa ?? null,
    threshold: result.threshold,
    passed: result.passed,
    confusion: ConfusionWireSchema.parse(result.confusion),
    disagreements: result.disagreements.map((disagreement) => DisagreementWireSchema.parse(disagreement)),
  }));
