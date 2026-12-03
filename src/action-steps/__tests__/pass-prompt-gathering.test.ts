import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GathererHarness } from "#src/action-steps/__tests__/fixtures/gatherer-harness.js";

describe("gathering the review passes' prompts", () => {
  const harness = new GathererHarness();

  beforeEach(() => harness.setUp());

  afterEach(() => harness.tearDown());

  describe("the primary reviewer's instructions", () => {
    it("makes file coverage optional by default", async () => {
      const output = await harness.gatheredOutputs({});

      expect(output).toContain("File coverage is optional here.");
      expect(output).not.toMatch(/"required":\[[^\]]*"coverage"/);
    });

    it("asks for file coverage and requires it in the schema when the input is on", async () => {
      const output = await harness.gatheredOutputs({ REQUIRE_FILE_COVERAGE: "true" });

      expect(output).toContain("File coverage is required.");
      expect(output).toMatch(/"required":\[[^\]]*"coverage"/);
    });
  });

  describe("lens passes", () => {
    const outputOf = (name: string, output: string): string | undefined => new RegExp(`${name}<<(EOF_\\w+)\\n([\\s\\S]*?)\\n\\1\\n`).exec(output)?.[2];

    it("plans only the primary pass and sets no lens output by default", async () => {
      const output = await harness.gatheredOutputs({});

      expect(outputOf("prompt", output)).toContain("You are the reviewer for flight-rules-review");
      expect(output).not.toContain("lens_1_prompt");
      expect(output).not.toContain("lens_model");
      expect(harness.savedState().passes).toEqual([expect.objectContaining({ id: "primary", role: "primary", model: "claude-opus-5-5", maxTurns: 100 })]);
    });

    it("plans a lens slot per named lens, with the lens model and turns, and saves the plan", async () => {
      const output = await harness.gatheredOutputs({ ENSEMBLE_LENSES: "testing,design", LENS_MODEL: "claude-sonnet-5-5", LENS_MAX_TURNS: "40" });

      expect(outputOf("prompt", output)).toContain("You are the reviewer for flight-rules-review");
      expect(outputOf("lens_1_prompt", output)).toContain("Your lens is **testing**");
      expect(outputOf("lens_2_prompt", output)).toContain("Your lens is **design**");
      expect(output).not.toContain("lens_3_prompt");
      expect(output).toContain("lens_model=claude-sonnet-5-5\n");
      expect(output).toContain("lens_max_turns=40\n");
      const plan = JSON.parse(readFileSync(join(harness.outDir, "pass-plan.json"), "utf8")) as { id: string; role: string; lens?: string; model: string; maxTurns: number; promptFile: string }[];
      expect(plan.map(({ id, role, lens, model, maxTurns }) => ({ id, role, lens, model, maxTurns }))).toEqual([
        { id: "primary", role: "primary", model: "claude-opus-5-5", maxTurns: 100 },
        { id: "lens-1", role: "lens", lens: "testing", model: "claude-sonnet-5-5", maxTurns: 40 },
        { id: "lens-2", role: "lens", lens: "design", model: "claude-sonnet-5-5", maxTurns: 40 },
      ]);
      expect(plan[1]?.promptFile).toBe(join(harness.outDir, "prompts", "lens-1.md"));
      expect(harness.savedState().passes).toEqual(plan);
    });

    it("runs lenses on the primary model and turns when no lens model or turns are given", async () => {
      const output = await harness.gatheredOutputs({ ENSEMBLE_LENSES: "correctness" });

      expect(output).toContain("lens_model=claude-opus-5-5\n");
      expect(output).toContain("lens_max_turns=100\n");
    });
  });
});
