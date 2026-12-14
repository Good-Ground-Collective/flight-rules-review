import { join } from "node:path";
import { EvidenceReviewPlanner, SeveritySchema } from "@good-ground-collective/flight-rules/review";
import type { UnifiedDiffChanges } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { EvaluatedReview } from "#src/action-steps/models/evaluated-review/evaluated-review.js";
import type { EvaluationRequest } from "#src/action-steps/models/evaluation-request/evaluation-request.js";
import type { GatherState } from "#src/action-steps/models/gather-state/gather-state.js";
import { ActionReviewVerifier } from "#src/authority/services/review-verifier/review-verifier.js";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type { PullSnapshotSource } from "#src/pull-request/services/snapshot/pull-snapshot-source.js";
import type { LateFindings } from "#src/review/result/services/late-findings/late-findings.js";
import { ensembleReview } from "#src/review/result/services/ensemble/ensemble-review.js";
import { usageLimitNotice } from "#src/review/result/services/usage-limit/usage-limit-notice.js";
import { reviewValidator } from "#src/review/result/services/validation/review-validator.js";

/** Turns the reviewer's passes into an evidence-checked plan. */
export interface ReviewEvaluator {
  /**
   * Problems found along the way are returned, never thrown, so the pass ends INCOMPLETE instead of failing the step.
   * A pass the gather step already marked incomplete is not evaluated: its records carry forward unchanged.
   * Lens passes are merged into the primary pass's review before any check runs, and a lens that is missing or failed is a problem.
   * New findings the late-finding gate defers are returned in `deferred` and never reach the planner.
   */
  evaluate(request: EvaluationRequest): Promise<EvaluatedReview>;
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

/** Reads every pass's transcript, merges them, drops entries for findings that are not open and plans the pass against GitHub evidence. */
export class TranscriptReviewEvaluator implements ReviewEvaluator {
  private readonly props: z.output<typeof TranscriptReviewEvaluatorPropsSchema>;

  constructor(props: TranscriptReviewEvaluatorProps) {
    this.props = TranscriptReviewEvaluatorPropsSchema.parse(props);
  }

  async evaluate(request: EvaluationRequest): Promise<EvaluatedReview> {
    const { gathered, transcriptsDir, changes } = request;
    const evaluated: EvaluatedReview = {
      review: undefined,
      records: gathered.recovered.records.map((entry) => entry.record),
      added: [],
      deferred: [],
      outcome: "INCOMPLETE",
      usageLimit: undefined,
      ensemble: undefined,
      problems: [],
      notes: [],
    };
    if (gathered.incompleteReason !== "") return evaluated;

    const read = ensembleReview.read({
      transcripts: gathered.passes.map((pass) => ({ passId: pass.id, lens: pass.lens, file: join(transcriptsDir, `${pass.id}.json`) })),
    });
    if (!read.ok) {
      evaluated.problems.push(...read.problems);
      evaluated.usageLimit = read.usageLimit;
      if (read.usageLimit !== undefined) this.props.log(`::warning::${usageLimitNotice.describe(read.usageLimit)}`);
      return evaluated;
    }

    if (read.lensCount > 0) evaluated.ensemble = { lensCount: read.lensCount, trace: read.trace };
    try {
      await this.plan(gathered, read.output, changes, evaluated);
    } catch (error) {
      evaluated.problems.push(`the review result was rejected: ${(error as Error).message}`);
    }
    return evaluated;
  }

  private async plan(gathered: GatherState, output: unknown, changes: UnifiedDiffChanges | undefined, evaluated: EvaluatedReview): Promise<void> {
    const open = gathered.recovered.records.filter((entry) => entry.record.status === "open").map((entry) => entry.record.finding.id);
    const validated = reviewValidator.validate({
      output,
      openFindingIds: open,
      tierA: gathered.tierA,
      charters: gathered.charters,
      requireFileCoverage: gathered.requireFileCoverage,
      changedPaths: gathered.changedPaths,
    });
    evaluated.problems.push(...validated.problems);

    const { review, deferred } = this.props.lateFindings.split({ review: validated.review, changes, threshold: this.props.lateFindingThreshold });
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
    evaluated.notes.push(...plan.notes);
  }
}
