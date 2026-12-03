import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { reviewPassPlanner, type ReviewPassPlanRequest } from "#src/action-steps/services/pass-planning/review-pass-planner.js";

describe("FileReviewPassPlanner", () => {
  let kitHome: string;
  let outDir: string;

  const request = (settings: Partial<ReviewPassPlanRequest["settings"]> = {}): ReviewPassPlanRequest => ({
    settings: { model: "claude-opus-5-5", maxTurns: 100, lenses: [], ...settings },
    kitHome,
    outDir,
    prNumber: 7,
    repository: "o/r",
    contextDir: "/ctx",
    trustedRef: "base1",
    headSha: "head1",
    requireFileCoverage: false,
  });

  beforeEach(() => {
    kitHome = mkdtempSync(join(tmpdir(), "planner-kit-"));
    outDir = mkdtempSync(join(tmpdir(), "planner-out-"));
    mkdirSync(join(kitHome, "prompts", "lenses"), { recursive: true });
    writeFileSync(join(kitHome, "prompts", "reviewer.md"), "Primary review of #{{PR_NUMBER}} at {{HEAD_SHA}}.");
    writeFileSync(join(kitHome, "prompts", "lens.md"), "Lens {{LENS_NAME}} of #{{PR_NUMBER}}: {{LENS_FOCUS}}");
    for (const lens of ["correctness", "design", "testing"]) writeFileSync(join(kitHome, "prompts", "lenses", `${lens}.md`), `Focus on ${lens}.\n`);
  });

  it("plans the primary pass alone when no lens is named", () => {
    const plan = reviewPassPlanner.plan(request());

    expect(plan).toEqual([{ id: "primary", role: "primary", promptFile: join(outDir, "prompts", "primary.md"), model: "claude-opus-5-5", maxTurns: 100 }]);
    expect(readFileSync(plan[0]?.promptFile ?? "", "utf8")).toBe("Primary review of #7 at head1.");
  });

  it("plans one lens pass per lens in slot order, each with its own rendered prompt", () => {
    const plan = reviewPassPlanner.plan(request({ lenses: ["testing", "correctness"] }));

    expect(plan.map(({ id, role, lens }) => ({ id, role, lens }))).toEqual([
      { id: "primary", role: "primary", lens: undefined },
      { id: "lens-1", role: "lens", lens: "testing" },
      { id: "lens-2", role: "lens", lens: "correctness" },
    ]);
    expect(plan.map((pass) => readFileSync(pass.promptFile, "utf8"))).toEqual([
      "Primary review of #7 at head1.",
      "Lens testing of #7: Focus on testing.",
      "Lens correctness of #7: Focus on correctness.",
    ]);
  });

  it("gives lens passes the lens model and turns, falling back to the primary pass's", () => {
    const own = reviewPassPlanner.plan(request({ lenses: ["design"], lensModel: "claude-sonnet-5-5", lensMaxTurns: 30 }));
    const inherited = reviewPassPlanner.plan(request({ lenses: ["design"] }));

    expect(own.map(({ model, maxTurns }) => ({ model, maxTurns }))).toEqual([
      { model: "claude-opus-5-5", maxTurns: 100 },
      { model: "claude-sonnet-5-5", maxTurns: 30 },
    ]);
    expect(inherited[1]).toMatchObject({ model: "claude-opus-5-5", maxTurns: 100 });
  });

  it("saves the plan as pass-plan.json", () => {
    const plan = reviewPassPlanner.plan(request({ lenses: ["design"] }));

    expect(JSON.parse(readFileSync(join(outDir, "pass-plan.json"), "utf8"))).toEqual(plan);
  });
});
