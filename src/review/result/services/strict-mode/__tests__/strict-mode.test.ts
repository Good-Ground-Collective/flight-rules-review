import { describe, expect, it } from "vitest";
import { RepositoryDist } from "#src/review/__tests__/fixtures/repository-dist.js";
import { strictMode } from "#src/review/result/services/strict-mode/strict-mode.js";
import { StrictCoverage } from "./fixtures/strict-coverage.js";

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

  it("builds a draft-07 reviewer schema that requires the extension", () => {
    const schema = strictMode.reviewerSchema({ kitHome: new RepositoryDist().path, requireFileCoverage: false });
    expect(schema.$schema).toBe("http://json-schema.org/draft-07/schema#");
    expect((schema.required as string[]).includes("extensions")).toBe(true);
    const extension = (schema.properties as any).extensions;
    expect(extension.required).toEqual(["flight_rules"]);
    const flightRules = extension.properties.flight_rules;
    expect(flightRules.properties.lint.properties.status.enum).toEqual(["absent"]);
    expect(flightRules.properties.charterCoverage.properties.mandates.items.properties.state.enum).toEqual(["reviewed", "waived", "not_applicable"]);
    expect(flightRules.$schema).toBeUndefined();
    expect(flightRules.properties.coverage.properties.files.type).toBe("array");
    expect(flightRules.required).not.toContain("coverage");
  });

  it("requires coverage in the reviewer schema when asked to, without changing the off schema", () => {
    const kitHome = new RepositoryDist().path;
    const off = strictMode.reviewerSchema({ kitHome: kitHome, requireFileCoverage: false }) as any;

    const on = strictMode.reviewerSchema({ kitHome: kitHome, requireFileCoverage: true }) as any;

    expect(on.properties.extensions.properties.flight_rules.required).toEqual([...off.properties.extensions.properties.flight_rules.required, "coverage"]);
    expect((strictMode.reviewerSchema({ kitHome: kitHome, requireFileCoverage: false }) as any).properties.extensions.properties.flight_rules.required).not.toContain("coverage");
  });

  it("reports changed files the coverage omits and files it lists twice", () => {
    const files = [
      { path: "src/a.ts", state: "reviewed" as const },
      { path: "src/a.ts", state: "reviewed" as const },
    ];
    const review = { review_complete: true, extensions: { flight_rules: { ...coverage, coverage: { files } } } };

    expect(strictMode.fileCoverageProblems({ review, changedPaths: ["src/a.ts", "src/b.ts"] })).toEqual(["file coverage omits src/b.ts", "file coverage lists src/a.ts twice"]);
  });

  it("accepts coverage that lists every changed file once", () => {
    const review = { review_complete: true, extensions: { flight_rules: { ...coverage, coverage: { files: [{ path: "src/a.ts", state: "reviewed" as const }] } } } };

    expect(strictMode.fileCoverageProblems({ review, changedPaths: ["src/a.ts"] })).toEqual([]);
  });
});
