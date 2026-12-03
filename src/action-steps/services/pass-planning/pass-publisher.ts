import { readFileSync } from "node:fs";
import type { PassPlan } from "#src/action-steps/schemas/pass-plan/pass-plan-schema.js";
import type { StepOutput } from "#src/action-steps/services/step-output/step-output.js";

/** Hands the planned passes to the workflow's Claude steps. */
export interface PassPublisher {
  /**
   * Sets `prompt` for the primary pass and `lens_<slot>_prompt` for each lens slot the plan fills; a slot the plan leaves
   * empty gets no output, so its step does not run. Every lens pass shares one model and one turn budget, set as `lens_model`
   * and `lens_max_turns` when the plan has lenses.
   */
  publish(request: { output: StepOutput; plan: PassPlan }): void;
}

/** Reads each pass's prompt back from the file the planner wrote. */
export class FilePassPublisher implements PassPublisher {
  publish(request: { output: StepOutput; plan: PassPlan }): void {
    const { output, plan } = request;
    for (const pass of plan) {
      const prompt = readFileSync(pass.promptFile, "utf8");
      output.set(pass.role === "primary" ? "prompt" : `${pass.id.replace("-", "_")}_prompt`, prompt);
    }

    const [firstLens] = plan.filter((pass) => pass.role === "lens");
    if (firstLens === undefined) return;
    output.setLine("lens_model", firstLens.model);
    output.setLine("lens_max_turns", String(firstLens.maxTurns));
  }
}

export const passPublisher: PassPublisher = new FilePassPublisher();
