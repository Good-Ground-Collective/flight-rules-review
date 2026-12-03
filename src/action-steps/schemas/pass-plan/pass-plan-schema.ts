import { z } from "zod";
import { ReviewLensSchema } from "#src/review/result/schemas/review-lens/review-lens-schema.js";

export const PlannedPassSchema = z.object({
  id: z.string().min(1).describe("`primary`, or `lens-<slot>` for the lens in that slot; it also names the pass's transcript file."),
  role: z.enum(["primary", "lens"]),
  lens: ReviewLensSchema.optional().describe("The lens a lens pass reviews through; absent for the primary pass."),
  promptFile: z.string().min(1).describe("The pass's rendered prompt."),
  model: z.string().min(1).describe("The model the pass runs with."),
  maxTurns: z.number().int().positive(),
});
export type PlannedPass = z.output<typeof PlannedPassSchema>;

/** The passes of one review, primary first: the contents of `pass-plan.json`. */
export const PassPlanSchema = z.array(PlannedPassSchema).min(1);
export type PassPlan = z.output<typeof PassPlanSchema>;
