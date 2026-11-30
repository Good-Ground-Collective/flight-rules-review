import { reviewContract } from "@good-ground-collective/flight-rules/review";
import type { NewFinding, Review } from "@good-ground-collective/flight-rules/review";
import type { EvalIssue } from "@good-ground-collective/flight-rules/review/eval";
import type { ReviewAttempt } from "#src/eval/models/review-attempt/review-attempt.js";
import type { ReviewSource, ReviewSourceRequest } from "#src/eval/services/review-sources/review-source.js";

/** A reviewer that reports exactly the planted issues: the ceiling that checks the pipeline and the judge. Its review is not put through strict mode. */
export class OracleReviewSource implements ReviewSource {
  private static readonly subjectLimit = 400;

  readonly reviewer = "oracle";

  async obtain(request: ReviewSourceRequest): Promise<ReviewAttempt> {
    const { issues } = request.plantedCase.eval;
    const review: Review = reviewContract.parse({
      contract_version: 1,
      schema_revision: 1,
      head_sha: request.built.headSha,
      summary: "The oracle reviewer reports every planted issue.",
      outcome: issues.length === 0 ? "APPROVED" : "CHANGES_NEEDED",
      outcome_reason: "The oracle reports each planted issue as a blocking finding.",
      review_complete: true,
      remaining_risk: "Only the planted issues are reported.",
      findings: issues.map((issue) => this.finding(issue)),
      prior_findings: [],
    });
    return { valid: true, review, costUsd: 0, durationMs: 0 };
  }

  private finding(issue: EvalIssue): NewFinding {
    return {
      label: "issue",
      type: "fix",
      blocking: true,
      severity: issue.severity ?? "major",
      path: issue.path,
      line: issue.line,
      start_line: issue.start_line,
      category: issue.category,
      subject: (issue.description.split("\n")[0] ?? "").slice(0, OracleReviewSource.subjectLimit),
      discussion: issue.description,
      details: issue.description,
      resolved_when: "The defect described in this finding is fixed.",
    };
  }
}
