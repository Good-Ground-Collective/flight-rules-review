import { z } from "zod";
import { AgreementResultObjectSchema, AgreementResultWireSchema } from "#src/eval/agreement/schemas/agreement-result/agreement-result-schema.js";

/** What re-running the current judge on the labelled pairs found, as `judge-rejudge.json` holds it: the agreement result plus how often the judge flipped its own verdict. */
export const RejudgeResultWireSchema = AgreementResultObjectSchema.extend({
  repeats: z.number().int(),
  flippedPairIds: z.array(z.string()).describe("The pairs whose repeats did not all get the same verdict."),
  selfFlipRate: z.number().describe("The share of pairs whose repeats did not all get the same verdict."),
}).transform((result) => ({
  ...AgreementResultWireSchema.parse(result),
  repeats: result.repeats,
  self_flip_rate: result.selfFlipRate,
  flipped_pair_ids: result.flippedPairIds,
}));
