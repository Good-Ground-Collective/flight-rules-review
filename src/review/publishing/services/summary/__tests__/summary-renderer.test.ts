import { FlightRulesExtensionSchema, JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import type { FlightRulesExtension } from "@good-ground-collective/flight-rules/review";
import { describe, expect, it } from "vitest";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import type { SummaryInput } from "#src/review/publishing/models/summary-input/summary-input.js";
import { SUMMARY_MARKER } from "#src/review/state/models/recovered-state/recovered-state.js";
import { summaryRenderer, SUMMARY_BUDGET } from "#src/review/publishing/services/summary/summary-renderer.js";

const { HEAD } = reviewFixtures;
const codec = new JsonReviewCodec();

describe("renderSummary", () => {
  it("leads with the outcome and ends with a parseable state marker", () => {
    const rec = reviewFixtures.record();
    const body = summaryRenderer.render({
      outcome: "CHANGES_NEEDED",
      headSha: HEAD,
      outcomeReason: "One blocking fix.",
      problems: [],
      notes: [],
      records: [{ record: rec, location: { kind: "review_comment", comment_id: 1 }, url: "https://x" }],
      informational: [],
      transitions: [],
      requireFileCoverage: false,
    });
    expect(body.startsWith(SUMMARY_MARKER)).toBe(true);
    expect(body).toContain("> [!CAUTION]");
    expect(body).toContain("### Required fixes");
    const state = codec.readState({ body, authorId: 1, trustedAuthorIds: [1] });
    expect(state?.records).toEqual([{ id: rec.finding.id, status: "open", location: { kind: "review_comment", comment_id: 1 } }]);
  });

  it("names every problem when incomplete and stays under budget", () => {
    const records = Array.from({ length: 400 }, (_, index) => ({
      record: reviewFixtures.record({ id: `f-${index.toString(16).padStart(10, "0")}`, subject: "x".repeat(300), blocking: false, severity: "minor", label: "suggestion" }),
      location: { kind: "review_comment" as const, comment_id: index + 1 },
      url: "https://x",
    }));
    const body = summaryRenderer.render({ outcome: "INCOMPLETE", headSha: HEAD, problems: ["state write failed"], notes: [], records, informational: [], transitions: [], requireFileCoverage: false });
    expect(body).toContain("state write failed");
    expect(body.length).toBeLessThanOrEqual(SUMMARY_BUDGET);
  });

  it("explains a usage limit with its reset time and a rerun link, keeping the state marker", () => {
    const body = summaryRenderer.render({
      outcome: "INCOMPLETE",
      headSha: HEAD,
      problems: [],
      notes: [],
      records: [],
      informational: [],
      transitions: [],
      requireFileCoverage: false,
      runUrl: "https://github.com/o/r/actions/runs/11",
      usageLimit: { resetsAt: new Date("2026-11-30T07:00:00Z"), limitType: "five_hour" },
    });

    expect(body).toContain("> **Incomplete: Claude usage limit reached.**");
    expect(body).toContain("> **Resets:** 2026-11-30 07:00 UTC");
    expect(body).toContain("> [**Rerun the review**](https://github.com/o/r/actions/runs/11) once the limit resets");
    expect(body).not.toContain("after fixing the cause");
    expect(codec.readState({ body, authorId: 1, trustedAuthorIds: [1] })?.outcome).toBe("INCOMPLETE");
  });

  describe("lens passes", () => {
    const input = (overrides: Partial<SummaryInput>): SummaryInput => ({
      outcome: "APPROVED",
      headSha: HEAD,
      problems: [],
      notes: [],
      records: [],
      informational: [],
      transitions: [],
      requireFileCoverage: false,
      ...overrides,
    });

    it("shows the lens count and folds the merge trace with the primary pass named", () => {
      const body = summaryRenderer.render(input({ ensemble: { lensCount: 2, trace: [{ survivor: "aaaaaaaaaaaaaaaa", merged: ["bbbbbbbbbbbbbbbb"], lens_indexes: [0, 2] }] } }));

      expect(body).toContain("· 2 lens passes");
      expect(body).toContain("<summary>Lens passes: 2 · 1 merged finding</summary>");
      expect(body).toContain("- `aaaaaaaaaaaaaaaa` absorbed `bbbbbbbbbbbbbbbb` (primary, lens 2)");
    });

    it("says no finding was merged when the passes reported different findings", () => {
      const body = summaryRenderer.render(input({ ensemble: { lensCount: 1, trace: [] } }));

      expect(body).toMatch(/· 1 lens pass$/m);
      expect(body).toContain("No finding was reported by more than one pass.");
    });

    it("shows nothing about lens passes for a single pass", () => {
      const body = summaryRenderer.render(input({}));

      expect(body).not.toContain("lens pass");
      expect(body).not.toContain("Lens passes:");
    });
  });

  describe("file coverage", () => {
    type CoveredFile = NonNullable<FlightRulesExtension["coverage"]>["files"][number];

    const coverageOf = (files: CoveredFile[]): FlightRulesExtension => ({ ...FlightRulesExtensionSchema.parse(reviewFixtures.review([], "APPROVED").extensions?.flight_rules), coverage: { files } });
    const input = (overrides: Partial<SummaryInput>): SummaryInput => ({
      outcome: "APPROVED",
      headSha: HEAD,
      problems: [],
      notes: [],
      records: [],
      informational: [],
      transitions: [],
      requireFileCoverage: true,
      ...overrides,
    });
    const files: CoveredFile[] = [
      { path: "src/a.ts", state: "reviewed", hunks_reviewed: 3 },
      { path: "dist/app.js", state: "skipped_generated", note: "bundle | output" },
      { path: "logo.png", state: "skipped_binary" },
      { path: "LICENSE", state: "not_applicable" },
    ];

    it("counts reviewed and skipped files and lists each one in the coverage fold", () => {
      const body = summaryRenderer.render(input({ coverage: coverageOf(files) }));

      expect(body).toContain("Files: 1 reviewed · 2 skipped · 1 not applicable");
      expect(body).toContain("| File | State | Hunks | Note |");
      expect(body).toContain("| src/a.ts | reviewed | 3 |  |");
      expect(body).toContain("| dist/app.js | skipped_generated |  | bundle \\| output |");
    });

    it("ignores coverage.files when file coverage was not requested", () => {
      const body = summaryRenderer.render(input({ coverage: coverageOf(files), requireFileCoverage: false }));

      expect(body).not.toContain("Files:");
      expect(body).not.toContain("| File |");
      expect(body).toContain("Charter coverage:");
    });

    it("shows no file lines when the reviewer reported no file coverage", () => {
      const body = summaryRenderer.render(input({ coverage: FlightRulesExtensionSchema.parse(reviewFixtures.review([], "APPROVED").extensions?.flight_rules) }));

      expect(body).not.toContain("Files:");
      expect(body).not.toContain("| File |");
    });

    it("drops the file table before the coverage fold when the summary outgrows its budget", () => {
      const many: CoveredFile[] = Array.from({ length: 2000 }, (_, index) => ({ path: `src/generated/file-${index}.ts`, state: "reviewed", hunks_reviewed: 1, note: "x".repeat(20) }));
      const records = Array.from({ length: 30 }, (_, index) => ({
        record: reviewFixtures.record({ id: `f-${index.toString(16).padStart(10, "0")}`, subject: "x".repeat(300), blocking: false, severity: "minor", label: "suggestion" }),
        location: { kind: "review_comment" as const, comment_id: index + 1 },
        url: "https://x",
      }));

      const body = summaryRenderer.render(input({ coverage: coverageOf(many), records }));

      expect(body.length).toBeLessThanOrEqual(SUMMARY_BUDGET);
      expect(body).toContain("Files: 2000 reviewed · 0 skipped · 0 not applicable");
      expect(body).not.toContain("| File |");
    });
  });
});
