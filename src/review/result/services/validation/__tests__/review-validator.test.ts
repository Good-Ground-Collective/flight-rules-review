import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { reviewValidator } from "#src/review/result/services/validation/review-validator.js";

describe("StrictReviewValidator", () => {
  const request = (output: unknown, openFindingIds: string[] = []) => ({ output, openFindingIds, tierA: ["M-1"], charters: ["coding-charter"], requireFileCoverage: false, changedPaths: [] as string[] });
  const stillOpen = (id: string) => ({ id, status: "still_open" as const, reason: "Still there." });

  it("returns a complete review with no problems", () => {
    const output = reviewFixtures.review([], "APPROVED");

    const validated = reviewValidator.validate(request(output));

    expect(validated.problems).toEqual([]);
    expect(validated.review).toEqual(output);
  });

  it("drops entries for unknown or closed findings and names each one", () => {
    const output = { ...reviewFixtures.review([], "APPROVED"), prior_findings: [stillOpen("f-aaaaaaaaaa"), stillOpen("f-bbbbbbbbbb")] };

    const validated = reviewValidator.validate(request(output, ["f-aaaaaaaaaa"]));

    expect(validated.problems).toEqual(["the reviewer returned an entry for unknown or closed finding f-bbbbbbbbbb"]);
    expect(validated.review.prior_findings.map((entry) => entry.id)).toEqual(["f-aaaaaaaaaa"]);
  });

  it("reports strict-mode coverage gaps after the finding problems", () => {
    const output = reviewFixtures.review([], "APPROVED");

    const validated = reviewValidator.validate({ ...request(output), tierA: ["M-1", "M-9"] });

    expect(validated.problems).toEqual(["Tier A coverage omits M-9"]);
  });

  it("leaves file coverage unchecked unless the request asks for it", () => {
    const output = reviewFixtures.review([], "APPROVED");

    expect(reviewValidator.validate({ ...request(output), changedPaths: ["src/a.ts"] }).problems).toEqual([]);
  });

  it("reports changed files the review omits when file coverage is required", () => {
    const output = reviewFixtures.review([], "APPROVED");

    const validated = reviewValidator.validate({ ...request(output), requireFileCoverage: true, changedPaths: ["src/a.ts"] });

    expect(validated.problems).toEqual(["file coverage omits src/a.ts"]);
  });

  it("throws when the output is not a review", () => {
    expect(() => reviewValidator.validate(request({ nonsense: true }))).toThrow(ZodError);
  });
});
