import { describe, expect, it } from "vitest";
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
  it("parses the gather input from the injected env and applies defaults", () => {
    const input = new ProcessActionEnvironment({
      env: { ...base, WORKSPACE: "/ws", GITHUB_OUTPUT: "/o", REQUIRE_DECISION_MAPPING: " TRUE " },
    }).gatherInput();
    expect(input.PR_NUMBER).toBe(7);
    expect(input.CONTEXT_PATH).toBe("CODE-REVIEW.md");
    expect(input.MAX_CHANGED_LINES).toBe(20000);
    expect(input.GITHUB_API_URL).toBe("https://api.github.com");
    expect(input.REQUIRE_DECISION_MAPPING).toBe(true);
  });

  it("parses the post input from the injected env and applies defaults", () => {
    const input = new ProcessActionEnvironment({ env: { ...base, DRY_RUN: "true", FAIL_ON: "never" } }).postInput();
    expect(input.DRY_RUN).toBe(true);
    expect(input.APPROVE).toBe(false);
    expect(input.FAIL_ON).toBe("never");
    expect(input.GITHUB_SERVER_URL).toBe("https://github.com");
  });

  it("rejects an env missing a required variable", () => {
    expect(() => new ProcessActionEnvironment({ env: {} }).postInput()).toThrow();
  });

  it("reads process.env when no env is injected", () => {
    const previous = process.env.GITHUB_REPOSITORY;
    process.env.GITHUB_REPOSITORY = "bad";
    try {
      expect(() => new ProcessActionEnvironment().postInput()).toThrow();
    } finally {
      if (previous === undefined) delete process.env.GITHUB_REPOSITORY;
      else process.env.GITHUB_REPOSITORY = previous;
    }
  });
});
