import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { PassPlanSchema, type PassPlan, type PlannedPass } from "#src/action-steps/schemas/pass-plan/pass-plan-schema.js";
import { PassSettingsSchema } from "#src/action-steps/schemas/pass-settings/pass-settings-schema.js";
import { reviewerPrompt } from "#src/action-steps/services/prompt-rendering/reviewer-prompt.js";
import type { ReviewLens } from "#src/review/result/schemas/review-lens/review-lens-schema.js";

const ReviewPassPlanRequestSchema = z.object({
  settings: PassSettingsSchema,
  kitHome: z.string().describe("The directory holding `prompts/`."),
  outDir: z.string().describe("Where `prompts/<id>.md` for every pass and `pass-plan.json` are written."),
  prNumber: z.number(),
  repository: z.string().describe("The repository as owner/name."),
  contextDir: z.string().describe("The directory every pass reads."),
  trustedRef: z.string(),
  headSha: z.string(),
  requireFileCoverage: z.boolean().describe("Whether every pass must account for every changed file in `coverage.files`."),
});
export type ReviewPassPlanRequest = z.input<typeof ReviewPassPlanRequestSchema>;

/** Decides which review passes one head gets and renders each pass's prompt. */
export interface ReviewPassPlanner {
  /** The primary pass first, then one pass per lens in slot order, each with its prompt written to disk; the plan is saved as `pass-plan.json`. */
  plan(request: ReviewPassPlanRequest): PassPlan;
}

/** Writes the prompts and the plan under `outDir`; the action's gather step and the offline eval plan their passes through it, so both review the same way. */
export class FileReviewPassPlanner implements ReviewPassPlanner {
  plan(request: ReviewPassPlanRequest): PassPlan {
    const { settings, outDir, ...promptRequest } = ReviewPassPlanRequestSchema.parse(request);
    const promptsDir = join(outDir, "prompts");
    mkdirSync(promptsDir, { recursive: true });

    const lensSlots = settings.lenses.map((lens, index) => ({ id: `lens-${index + 1}`, lens }));
    const passes = [
      this.pass({ id: "primary", model: settings.model, maxTurns: settings.maxTurns, promptsDir, prompt: reviewerPrompt.render(promptRequest) }),
      ...lensSlots.map(({ id, lens }) =>
        this.pass({
          id,
          lens,
          model: settings.lensModel ?? settings.model,
          maxTurns: settings.lensMaxTurns ?? settings.maxTurns,
          promptsDir,
          prompt: reviewerPrompt.render({ ...promptRequest, lens }),
        }),
      ),
    ];

    const plan = PassPlanSchema.parse(passes);
    writeFileSync(join(outDir, "pass-plan.json"), `${JSON.stringify(plan, null, 2)}\n`);
    return plan;
  }

  private pass(input: { id: string; lens?: ReviewLens; model: string; maxTurns: number; promptsDir: string; prompt: string }): PlannedPass {
    const promptFile = join(input.promptsDir, `${input.id}.md`);
    writeFileSync(promptFile, input.prompt);
    return {
      id: input.id,
      role: input.lens === undefined ? "primary" : "lens",
      ...(input.lens === undefined ? {} : { lens: input.lens }),
      promptFile,
      model: input.model,
      maxTurns: input.maxTurns,
    };
  }
}

export const reviewPassPlanner: ReviewPassPlanner = new FileReviewPassPlanner();
