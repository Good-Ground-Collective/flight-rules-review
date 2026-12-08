import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { PassPlan } from "#src/action-steps/schemas/pass-plan/pass-plan-schema.js";
import { passPublisher } from "#src/action-steps/services/pass-planning/pass-publisher.js";
import type { StepOutput } from "#src/action-steps/services/step-output/step-output.js";

describe("FilePassPublisher", () => {
  const outputOf = (outputs: Record<string, string>): StepOutput => ({
    set: (name, value) => void (outputs[name] = value),
    setLine: (name, value) => void (outputs[name] = value),
  });

  const planOf = (lenses: string[]): PassPlan => {
    const directory = mkdtempSync(join(tmpdir(), "publisher-"));
    const pass = (id: string, lens: PassPlan[number]["lens"]): PassPlan[number] => {
      const promptFile = join(directory, `${id}.md`);
      writeFileSync(promptFile, `prompt of ${id}`);
      return { id, role: lens === undefined ? "primary" : "lens", ...(lens === undefined ? {} : { lens }), promptFile, model: "m", maxTurns: 9 };
    };
    return [pass("primary", undefined), ...lenses.map((lens, index) => pass(`lens-${index + 1}`, lens as PassPlan[number]["lens"]))];
  };

  it("sets only the primary prompt when there are no lens passes", () => {
    const outputs: Record<string, string> = {};
    passPublisher.publish({ output: outputOf(outputs), plan: planOf([]) });

    expect(outputs).toEqual({ prompt: "prompt of primary" });
  });

  it("sets a prompt output for each lens slot it fills and the lens model and turns, leaving later slots unset", () => {
    const outputs: Record<string, string> = {};

    passPublisher.publish({ output: outputOf(outputs), plan: planOf(["design", "testing"]) });

    expect(outputs).toEqual({ prompt: "prompt of primary", lens_1_prompt: "prompt of lens-1", lens_2_prompt: "prompt of lens-2", lens_model: "m", lens_max_turns: "9" });
    expect(outputs.lens_3_prompt).toBeUndefined();
  });
});
