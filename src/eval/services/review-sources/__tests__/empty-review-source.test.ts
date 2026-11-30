import { reviewContract } from "@good-ground-collective/flight-rules/review";
import { describe, expect, it } from "vitest";
import { evalCaseFixtures } from "#src/eval/__tests__/fixtures/eval-case-fixtures.js";
import { EmptyReviewSource } from "#src/eval/services/review-sources/empty-review-source.js";

describe("EmptyReviewSource", () => {
  it("returns a review with no findings for the case's head", async () => {
    const attempt = await new EmptyReviewSource().obtain(evalCaseFixtures.request());

    expect(attempt).toMatchObject({ valid: true, costUsd: 0, review: { findings: [], head_sha: evalCaseFixtures.HEAD } });
    expect(attempt.valid && reviewContract.parse(attempt.review).findings).toEqual([]);
  });
});
