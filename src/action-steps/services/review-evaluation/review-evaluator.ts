import { EvidenceReviewPlanner, SeveritySchema, reviewContract } from "@good-ground-collective/flight-rules/review";
import type { Review, UnifiedDiffChanges } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { EvaluatedReview } from "#src/action-steps/models/evaluated-review/evaluated-review.js";
import type { GatherState } from "#src/action-steps/models/gather-state/gather-state.js";
import { ActionReviewVerifier } from "#src/authority/services/review-verifier/review-verifier.js";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type { PullSnapshotSource } from "#src/pull-request/services/snapshot/pull-snapshot-source.js";
import type { LateFindings } from "#src/review/result/services/late-findings/late-findings.js";
import { strictMode } from "#src/review/result/services/strict-mode/strict-mode.js";
import { transcriptReader } from "#src/review/result/services/transcript/transcript-reader.js";
import { usageLimitNotice } from "#src/review/result/services/usage-limit/usage-limit-notice.js";

/** Turns the reviewer's session into an evidence-checked plan. */
export interface ReviewEvaluator {
  /**
   * Problems found along the way are returned, never thrown, so the pass ends INCOMPLETE instead of failing the step.
   * A pass the gather step already marked incomplete is not evaluated: its records carry forward unchanged.
   * New findings the late-finding gate defers are returned in `deferred` and never reach the planner.
   */
  evaluate(gathered: GatherState, executionFile: string, changes: UnifiedDiffChanges | undefined): Promise<EvaluatedReview>;
}

const TranscriptReviewEvaluatorPropsSchema = z.object({
  client: z.custom<GitHubClient>((value) => typeof value === "object" && value !== null),
  repo: z.string().describe("The repository as owner/name."),
  pulls: z.custom<PullSnapshotSource>((value) => typeof value === "object" && value !== null),
  log: z.custom<(line: string) => void>((value) => typeof value === "function"),
  lateFindings: z.custom<LateFindings>((value) => typeof value === "object" && value !== null),
  lateFindingThreshold: SeveritySchema.describe("New findings on lines the PR already had are deferred when they rank below this severity."),
});
export type TranscriptReviewEvaluatorProps = z.input<typeof TranscriptReviewEvaluatorPropsSchema>;

/** Reads the execution transcript, drops entries for findings that are not open and plans the pass against GitHub evidence. */
export class TranscriptReviewEvaluator implements ReviewEvaluator {
  private readonly props: z.output<typeof TranscriptReviewEvaluatorPropsSchema>;

  constructor(props: TranscriptReviewEvaluatorProps) {
    this.props = TranscriptReviewEvaluatorPropsSchema.parse(props);
  }

  async evaluate(gathered: GatherState, executionFile: string, changes: UnifiedDiffChanges | undefined): Promise<EvaluatedReview> {
    const evaluated: EvaluatedReview = {
      review: undefined,
      records: gathered.recovered.records.map((entry) => entry.record),
      added: [],
      deferred: [],
      outcome: "INCOMPLETE",
      usageLimit: undefined,
      problems: [],
    };
    if (gathered.incompleteReason !== "") return evaluated;

    const execution = transcriptReader.read(executionFile);
    if (!execution.ok && execution.usageLimit !== undefined) {
      evaluated.usageLimit = execution.usageLimit;
      this.props.log(`::warning::${usageLimitNotice.describe(execution.usageLimit)}`);
    } else if (!execution.ok) {
      evaluated.problems.push(execution.reason);
    } else {
      try {
        await this.plan(gathered, execution.output, changes, evaluated);
      } catch (error) {
        evaluated.problems.push(`the review result was rejected: ${(error as Error).message}`);
      }
    }
    return evaluated;
  }

  private async plan(gathered: GatherState, output: unknown, changes: UnifiedDiffChanges | undefined, evaluated: EvaluatedReview): Promise<void> {
    const candidate = reviewContract.parse(output);
    const open = new Set(gathered.recovered.records.filter((entry) => entry.record.status === "open").map((entry) => entry.record.finding.id));
    for (const entry of candidate.prior_findings.filter((prior) => !open.has(prior.id)))
      evaluated.problems.push(`the reviewer returned an entry for unknown or closed finding ${entry.id}`);
    const validated: Review = { ...candidate, prior_findings: candidate.prior_findings.filter((entry) => open.has(entry.id)) };
    evaluated.problems.push(...strictMode.problems({ review: validated, tierA: gathered.tierA, charters: gathered.charters }));

    const { review, deferred } = this.props.lateFindings.split({ review: validated, changes, threshold: this.props.lateFindingThreshold });
    evaluated.review = review;
    evaluated.deferred = deferred;

    const planner = new EvidenceReviewPlanner({
      verifier: new ActionReviewVerifier({
        client: this.props.client,
        repo: this.props.repo,
        prNumber: gathered.prNumber,
        prAuthorId: (await this.props.pulls.pull(gathered.prNumber)).user.id,
        policy: gathered.policy,
      }),
    });
    const plan = await planner.plan({ review, records: evaluated.records, headSha: gathered.headSha });
    evaluated.records = plan.records;
    evaluated.added = plan.informational;
    evaluated.outcome = plan.outcome;
    evaluated.problems.push(...plan.problems);
  }
}
