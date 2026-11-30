import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { StrictCoverage } from "./fixtures/strict-coverage.js";
import { strictMode } from "#src/review/result/services/strict-mode/strict-mode.js";

describe("FlightRulesStrictMode", () => {
  const coverage = new StrictCoverage().coverage;

  it("accepts full coverage", () => {
    expect(strictMode.problems({ review: { review_complete: true, extensions: { flight_rules: coverage } }, tierA: ["M-1", "M-2"], charters: ["coding-charter"] })).toEqual([]);
  });

  it("flags missing mandates, charters, enforced claims and incomplete passes", () => {
    expect(strictMode.problems({ review: { review_complete: true, extensions: { flight_rules: coverage } }, tierA: ["M-1", "M-3"], charters: ["coding-charter", "coding-charter-typescript"] })).toEqual([
      "charter coverage omits coding-charter-typescript",
      "Tier A coverage omits M-3",
    ]);
    const enforced = structuredClone(coverage);
    enforced.charterCoverage.mandates[0]!.state = "enforced";
    expect(strictMode.problems({ review: { review_complete: true, extensions: { flight_rules: enforced } }, tierA: [], charters: [] })[0]).toMatch(/mandate state is not allowed for M-1 \(enforced\)/);
    expect(strictMode.problems({ review: { review_complete: false, incomplete_reason: "too big", extensions: { flight_rules: coverage } }, tierA: [], charters: [] })[0]).toMatch(/too big/);
  });

  it("accepts optional coverage.files without enforcing it", () => {
    const withFiles = { ...coverage, coverage: { files: [{ path: "src/a.ts", state: "reviewed" as const }] } };
    expect(strictMode.problems({ review: { review_complete: true, extensions: { flight_rules: withFiles } }, tierA: ["M-1", "M-2"], charters: ["coding-charter"] })).toEqual([]);
  });

  it("builds a draft-07 reviewer schema that requires the extension and survives single quotes", () => {
    const schema = strictMode.reviewerSchema(join(import.meta.dirname, "..", "..", "..", "..", "..", "..", "dist"));
    expect(schema.$schema).toBe("http://json-schema.org/draft-07/schema#");
    expect((schema.required as string[]).includes("extensions")).toBe(true);
    const extension = (schema.properties as any).extensions;
    expect(extension.required).toEqual(["flight_rules"]);
    expect(extension.properties.flight_rules.properties.lint.properties.status.enum).toEqual(["absent"]);
    expect(extension.properties.flight_rules.properties.charterCoverage.properties.mandates.items.properties.state.enum).toEqual(["reviewed", "waived", "not_applicable"]);
    expect(extension.properties.flight_rules.$schema).toBeUndefined();
    expect(extension.properties.flight_rules.properties.coverage.properties.files.type).toBe("array");
    expect(extension.properties.flight_rules.required).not.toContain("coverage");
    const text = strictMode.quotableJson({ description: "it's" });
    expect(text).not.toContain("'");
    expect(JSON.parse(text)).toEqual({ description: "it's" });
  });
});
