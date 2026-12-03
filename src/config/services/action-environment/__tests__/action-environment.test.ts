import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { actionEnvStub } from "#src/config/__tests__/fixtures/action-env-stub.js";
import { ProcessActionEnvironment } from "#src/config/services/action-environment/action-environment.js";

const base = {
  GITHUB_REPOSITORY: "o/r",
  GH_TOKEN: "t",
  PR_NUMBER: "7",
  APP_SLUG: "app",
  KIT_HOME: "/kit",
  OUT_DIR: "/out",
};
const reviewer = { MODEL: "claude-opus-5-5", MAX_TURNS: "100" };

describe("ProcessActionEnvironment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("parses the gather input from the process environment and applies defaults", () => {
    actionEnvStub.apply({ ...base, ...reviewer, WORKSPACE: "/ws", GITHUB_OUTPUT: "/o", REQUIRE_DECISION_MAPPING: " TRUE " });
    const input = new ProcessActionEnvironment().gatherInput();
    expect(input.PR_NUMBER).toBe(7);
    expect(input.CONTEXT_PATH).toBe("CODE-REVIEW.md");
    expect(input.MAX_CHANGED_LINES).toBe(20000);
    expect(input.GITHUB_API_URL).toBe("https://api.github.com");
    expect(input.REQUIRE_DECISION_MAPPING).toBe(true);
    expect(input.REQUIRE_FILE_COVERAGE).toBe(false);
  });

  it("parses the file-coverage flag as a boolean", () => {
    actionEnvStub.apply({ ...base, ...reviewer, WORKSPACE: "/ws", GITHUB_OUTPUT: "/o", REQUIRE_FILE_COVERAGE: " True " });

    expect(new ProcessActionEnvironment().gatherInput().REQUIRE_FILE_COVERAGE).toBe(true);
  });

  it("runs no lens pass and uses the primary model and turns for lenses unless told otherwise", () => {
    actionEnvStub.apply({ ...base, ...reviewer, WORKSPACE: "/ws", GITHUB_OUTPUT: "/o", ENSEMBLE_LENSES: "", LENS_MODEL: " ", LENS_MAX_TURNS: "" });
    const input = new ProcessActionEnvironment().gatherInput();

    expect(input).toMatchObject({ MODEL: "claude-opus-5-5", MAX_TURNS: 100, ENSEMBLE_LENSES: [], LENS_MODEL: undefined, LENS_MAX_TURNS: undefined });
  });

  it("parses the lens list in slot order with its model and turns", () => {
    actionEnvStub.apply({ ...base, ...reviewer, WORKSPACE: "/ws", GITHUB_OUTPUT: "/o", ENSEMBLE_LENSES: " design, correctness ", LENS_MODEL: "claude-sonnet-5-5", LENS_MAX_TURNS: "40" });
    const input = new ProcessActionEnvironment().gatherInput();

    expect(input).toMatchObject({ ENSEMBLE_LENSES: ["design", "correctness"], LENS_MODEL: "claude-sonnet-5-5", LENS_MAX_TURNS: 40 });
  });

  it("rejects an unknown lens and a lens listed twice", () => {
    actionEnvStub.apply({ ...base, ...reviewer, WORKSPACE: "/ws", GITHUB_OUTPUT: "/o", ENSEMBLE_LENSES: "design,security" });
    expect(() => new ProcessActionEnvironment().gatherInput()).toThrow(/ENSEMBLE_LENSES/);

    actionEnvStub.apply({ ...base, ...reviewer, WORKSPACE: "/ws", GITHUB_OUTPUT: "/o", ENSEMBLE_LENSES: "design,design" });
    expect(() => new ProcessActionEnvironment().gatherInput()).toThrow(/a lens may be listed only once/);
  });

  it("parses the post input from the process environment and applies defaults", () => {
    actionEnvStub.apply({ ...base, DRY_RUN: "true", FAIL_ON: "never" });
    const input = new ProcessActionEnvironment().postInput();
    expect(input.DRY_RUN).toBe(true);
    expect(input.APPROVE).toBe(false);
    expect(input.FAIL_ON).toBe("never");
    expect(input.GITHUB_SERVER_URL).toBe("https://github.com");
  });

  it("rejects an environment missing a required variable, naming it", () => {
    const { GH_TOKEN: _omitted, ...withoutToken } = base;
    actionEnvStub.apply(withoutToken);

    expect(() => new ProcessActionEnvironment().postInput()).toThrow(z.ZodError);
    expect(() => new ProcessActionEnvironment().postInput()).toThrow(/"GH_TOKEN"/);
  });

  it("rejects an invalid variable value, naming it", () => {
    actionEnvStub.apply({ ...base, GITHUB_REPOSITORY: "bad" });

    expect(() => new ProcessActionEnvironment().postInput()).toThrow(z.ZodError);
    expect(() => new ProcessActionEnvironment().postInput()).toThrow(/"GITHUB_REPOSITORY"/);
  });
});
