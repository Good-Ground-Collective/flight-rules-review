import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { actionEnvStub } from "#src/action-steps/__tests__/fixtures/action-env-stub.js";
import { ProcessActionEnvironment } from "#src/config/services/action-environment/action-environment.js";

const base = {
  GITHUB_REPOSITORY: "o/r",
  GH_TOKEN: "t",
  PR_NUMBER: "7",
  APP_SLUG: "app",
  KIT_HOME: "/kit",
  OUT_DIR: "/out",
};

describe("ProcessActionEnvironment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("parses the gather input from the process environment and applies defaults", () => {
    actionEnvStub.apply({ ...base, WORKSPACE: "/ws", GITHUB_OUTPUT: "/o", REQUIRE_DECISION_MAPPING: " TRUE " });
    const input = new ProcessActionEnvironment().gatherInput();
    expect(input.PR_NUMBER).toBe(7);
    expect(input.CONTEXT_PATH).toBe("CODE-REVIEW.md");
    expect(input.MAX_CHANGED_LINES).toBe(20000);
    expect(input.GITHUB_API_URL).toBe("https://api.github.com");
    expect(input.REQUIRE_DECISION_MAPPING).toBe(true);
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
    actionEnvStub.apply({ ...base });
    vi.stubEnv("GH_TOKEN", undefined);
    let error: unknown;
    try {
      new ProcessActionEnvironment().postInput();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(z.ZodError);
    expect((error as z.ZodError).issues.map((issue) => issue.path[0])).toContain("GH_TOKEN");
  });

  it("rejects an invalid variable value, naming it", () => {
    actionEnvStub.apply({ ...base, GITHUB_REPOSITORY: "bad" });
    let error: unknown;
    try {
      new ProcessActionEnvironment().postInput();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(z.ZodError);
    expect((error as z.ZodError).issues.map((issue) => issue.path[0])).toContain("GITHUB_REPOSITORY");
  });
});
