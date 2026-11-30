import { reviewContract } from "@good-ground-collective/flight-rules/review";
import type { EvalIssue } from "@good-ground-collective/flight-rules/review/eval";
import { describe, expect, it } from "vitest";
import { evalCaseFixtures } from "#src/eval/__tests__/fixtures/eval-case-fixtures.js";
import { OracleReviewSource } from "#src/eval/services/review-sources/oracle-review-source.js";

describe("OracleReviewSource", () => {
  const issueAt = (overrides: Partial<EvalIssue>): EvalIssue => ({ id: "i", path: "src/a.ts", line: 3, description: "d", ...overrides });
  const attemptFor = async (issues: EvalIssue[]) => new OracleReviewSource().obtain(evalCaseFixtures.request({ plantedCase: evalCaseFixtures.plantedCase({ issues }) }));

  it("reports one actionable blocking fix finding per issue at the issue's path and lines", async () => {
    const attempt = await attemptFor([issueAt({ start_line: 1, line: 3, severity: "critical", category: "correctness" }), issueAt({ id: "j", path: "src/b.ts", line: 9, severity: "minor" })]);

    expect(attempt.valid).toBe(true);
    const findings = attempt.valid ? attempt.review.findings : [];
    expect(findings).toMatchObject([
      { label: "issue", type: "fix", blocking: true, severity: "critical", path: "src/a.ts", start_line: 1, line: 3, category: "correctness" },
      { label: "issue", type: "fix", blocking: true, severity: "minor", path: "src/b.ts", line: 9 },
    ]);
  });

  it("uses the first line of the description, cut to 400 characters, as the subject", async () => {
    const attempt = await attemptFor([issueAt({ description: `${"x".repeat(450)}\nsecond line` })]);

    expect(attempt.valid && attempt.review.findings[0]?.subject).toBe("x".repeat(400));
  });

  it("falls back to major severity when the issue has none", async () => {
    const attempt = await attemptFor([issueAt({})]);

    expect(attempt.valid && attempt.review.findings[0]).toMatchObject({ severity: "major" });
  });

  it("produces a review that parses as the findings contract for the case's head", async () => {
    const attempt = await attemptFor([issueAt({})]);

    expect(attempt.valid && reviewContract.parse(attempt.review)).toMatchObject({ head_sha: evalCaseFixtures.HEAD, outcome: "CHANGES_NEEDED" });
  });
});
