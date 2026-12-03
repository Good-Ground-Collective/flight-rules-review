import { z } from "zod";
import { ReviewLensSchema } from "#src/review/result/schemas/review-lens/review-lens-schema.js";

/** What decides which review passes run: the primary pass's model and turns, and the lens passes that follow it. */
export const PassSettingsSchema = z.object({
  model: z.string().min(1).describe("The primary pass's model."),
  maxTurns: z.number().int().positive().describe("The primary pass's turn budget."),
  lenses: z.array(ReviewLensSchema).describe("The lens passes that follow the primary pass, in slot order. None means a single pass."),
  lensModel: z.string().min(1).optional().describe("The model of every lens pass; the primary model when unset."),
  lensMaxTurns: z.number().int().positive().optional().describe("The turn budget of every lens pass; the primary turn budget when unset."),
});
export type PassSettings = z.output<typeof PassSettingsSchema>;
export type PassSettingsInput = z.input<typeof PassSettingsSchema>;
