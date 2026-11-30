import { z } from "zod";
import { JsonLineSchema } from "#src/eval/agreement/schemas/json-line/json-line-schema.js";

/** The judge's verdict on one sampled pair, kept apart from the labels file so labelling stays blind. */
export const PairVerdictObjectSchema = z.object({
  pairId: z.string(),
  judgeSame: z.boolean(),
  judgeReason: z.string(),
  judgeModel: z.string(),
  judgePromptSha256: z.string(),
});
export type PairVerdict = z.output<typeof PairVerdictObjectSchema>;

/** A verdict as a line of the sidecar file. */
export const PairVerdictWireSchema = PairVerdictObjectSchema.transform((verdict) => ({
  pair_id: verdict.pairId,
  judge_same: verdict.judgeSame,
  judge_reason: verdict.judgeReason,
  judge_model: verdict.judgeModel,
  judge_prompt_sha256: verdict.judgePromptSha256,
}));

/** A line of the sidecar file, restored to camelCase keys. */
export const PairVerdictSchema = JsonLineSchema.pipe(
  z
    .object({
      pair_id: z.string(),
      judge_same: z.boolean(),
      judge_reason: z.string(),
      judge_model: z.string(),
      judge_prompt_sha256: z.string(),
    })
    .transform(
      (line): PairVerdict => ({
        pairId: line.pair_id,
        judgeSame: line.judge_same,
        judgeReason: line.judge_reason,
        judgeModel: line.judge_model,
        judgePromptSha256: line.judge_prompt_sha256,
      }),
    ),
);
