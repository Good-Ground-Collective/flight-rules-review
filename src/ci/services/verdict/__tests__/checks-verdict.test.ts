import { describe, expect, it } from "vitest";
import { CheckRunBuilder } from "#src/ci/__tests__/fixtures/check-run-builder.js";
import { checksVerdict } from "#src/ci/services/verdict/checks-verdict.js";

describe("GitHubChecksVerdict", () => {
  const builder = new CheckRunBuilder();

  it("recognises this workflow run's own jobs only", () => {
    expect(checksVerdict.isOwnRun(builder.run(), "11")).toBe(true);
    expect(checksVerdict.isOwnRun(builder.run(), "1")).toBe(false);
    expect(checksVerdict.isOwnRun(builder.run(), "")).toBe(false);
    expect(checksVerdict.isOwnRun(builder.run({ detailsUrl: null }), "11")).toBe(false);
  });

  it("is green only when every run and status has passed", () => {
    const { run, headChecks } = builder;
    expect(checksVerdict.isGreen(headChecks([run(), run({ conclusion: "skipped" })]))).toEqual({ green: true, reason: "" });
    expect(checksVerdict.isGreen(headChecks([run({ name: "test", status: "in_progress", conclusion: null })]))).toEqual({
      green: false,
      reason: "test still running",
    });
    expect(checksVerdict.isGreen(headChecks([run({ name: "lint", conclusion: "failure" })]))).toEqual({
      green: false,
      reason: "lint did not pass",
    });
    expect(checksVerdict.isGreen(headChecks([run()], "failure", 1))).toEqual({ green: false, reason: "commit status is failure" });
  });
});
