import { z } from "zod";
import { ConfusionObjectSchema, ConfusionWireSchema } from "#src/eval/agreement/schemas/confusion/confusion-schema.js";
import { DisagreementObjectSchema, DisagreementWireSchema } from "#src/eval/agreement/schemas/disagreement/disagreement-schema.js";

/** The agreement between the judge's recorded verdicts and the human labels, before it is mapped to the keys of a result file. */
export const AgreementResultObjectSchema = z.object({
  judgeModel: z.string(),
  judgePromptSha256: z.string(),
  pairs: z.number().int(),
  agreed: z.number().int(),
  rawAgreement: z.number(),
  kappa: z.number().optional().describe("Written as `cohen_kappa: null` when kappa is undefined."),
  threshold: z.number(),
  passed: z.boolean(),
  confusion: ConfusionObjectSchema,
  disagreements: z.array(DisagreementObjectSchema),
});

/** The agreement between the judge's recorded verdicts and the human labels, as `judge-agreement.json` holds it. */
export const AgreementResultWireSchema = AgreementResultObjectSchema.transform((result) => ({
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
