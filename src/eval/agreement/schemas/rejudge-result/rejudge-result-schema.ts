import { z } from "zod";
import { ConfusionObjectSchema, ConfusionWireSchema, DisagreementObjectSchema, DisagreementWireSchema } from "#src/eval/agreement/schemas/agreement-result/agreement-result-schema.js";

/** What re-running the current judge on the labelled pairs found, as `judge-rejudge.json` holds it. */
export const RejudgeResultWireSchema = z
  .object({
    judgeModel: z.string(),
    judgePromptSha256: z.string(),
    pairs: z.number().int(),
    repeats: z.number().int(),
    agreed: z.number().int(),
    rawAgreement: z.number(),
    kappa: z.number().optional().describe("Absent from the file when kappa is undefined."),
    threshold: z.number(),
    passed: z.boolean(),
    confusion: ConfusionObjectSchema,
    disagreements: z.array(DisagreementObjectSchema),
    flippedPairIds: z.array(z.string()).describe("The pairs whose repeats did not all get the same verdict."),
    selfFlipRate: z.number().describe("The share of pairs whose repeats did not all get the same verdict."),
  })
  .transform((result) => ({
    judge_model: result.judgeModel,
    judge_prompt_sha256: result.judgePromptSha256,
    pairs: result.pairs,
    repeats: result.repeats,
    agreed: result.agreed,
    raw_agreement: result.rawAgreement,
    cohen_kappa: result.kappa ?? null,
    threshold: result.threshold,
    passed: result.passed,
    confusion: ConfusionWireSchema.parse(result.confusion),
    disagreements: result.disagreements.map((disagreement) => DisagreementWireSchema.parse(disagreement)),
    self_flip_rate: result.selfFlipRate,
    flipped_pair_ids: result.flippedPairIds,
  }));
