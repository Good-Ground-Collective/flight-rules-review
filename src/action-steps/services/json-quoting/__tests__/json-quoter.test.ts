import { describe, expect, it } from "vitest";
import { jsonQuoter } from "#src/action-steps/services/json-quoting/json-quoter.js";

describe("ShellJsonQuoter", () => {
  it("replaces a single quote with the same bytes as the former strict-mode implementation", () => {
    expect(jsonQuoter.quote({ description: "it's" })).toBe('{"description":"it\\u0027s"}');
  });

  it("round-trips through JSON.parse", () => {
    expect(JSON.parse(jsonQuoter.quote({ description: "it's" }))).toEqual({ description: "it's" });
  });
});
