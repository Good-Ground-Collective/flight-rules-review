import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { FlightRulesExtensionSchema, UnifiedDiffChanges } from "@good-ground-collective/flight-rules/review";
import type { ReviewOutcome } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { EvaluatedReview } from "#src/action-steps/models/evaluated-review/evaluated-review.js";
import type { GatherState } from "#src/action-steps/models/gather-state/gather-state.js";
import { GitHubFinalGateReview } from "#src/action-steps/services/gate-review/final-gate-review.js";
import { JsonGatherStateFile } from "#src/action-steps/services/gather-state/gather-state-file.js";
import { TranscriptReviewEvaluator } from "#src/action-steps/services/review-evaluation/review-evaluator.js";
import { GitHubStepOutput } from "#src/action-steps/services/step-output/step-output.js";
import { GitHubSummarySaver, type SummarySaver } from "#src/action-steps/services/summary-saving/summary-saver.js";
import { GitHubHeadChecksSource } from "#src/ci/services/head-checks/head-checks-source.js";
import type { PostInput } from "#src/config/schemas/action-inputs/action-input-schemas.js";
import type { ActionEnvironment } from "#src/config/services/action-environment/action-environment.js";
import { FetchGitHubClient, type GitHubClient } from "#src/github/services/client/client.js";
import type { PullSnapshot } from "#src/pull-request/models/snapshot/pull-snapshot.js";
import { GitHubPullSnapshotSource, type PullSnapshotSource } from "#src/pull-request/services/snapshot/pull-snapshot-source.js";
import type { PublishResult } from "#src/review/publishing/models/publish-input/publish-input.js";
import { GitHubFollowUpComment, type FollowUpComment } from "#src/review/publishing/services/follow-up-comment/follow-up-comment.js";
import { GitHubReviewPublisher, type ReviewPublisher } from "#src/review/publishing/services/publisher/review-publisher.js";
import { summaryRenderer } from "#src/review/publishing/services/summary/summary-renderer.js";
import { threadResolver } from "#src/review/publishing/services/thread-resolution/thread-resolver.js";
import { reviewGate } from "#src/review/result/services/gate/review-gate.js";
import { lateFindings } from "#src/review/result/services/late-findings/late-findings.js";

interface PostRun {
  input: PostInput;
  gathered: GatherState;
  evaluated: EvaluatedReview;
  published: PublishResult;
  problems: string[];
  log: (line: string) => void;
  client: GitHubClient;
  pulls: PullSnapshotSource;
  saver: SummarySaver;
}

interface FollowUpRun {
  input: PostInput;
  gathered: GatherState;
  evaluated: EvaluatedReview;
  snapshot: PullSnapshot;
  client: GitHubClient;
  repo: string;
  log: (line: string) => void;
}

/** The last workflow step: publishes the review pass and decides whether the job fails. */
export interface ReviewPoster {
  /** Publishes the review and returns the process exit code; an unexpected failure is reported as an `::error::` line and exit code 1. */
  run(): Promise<number>;
}

const ActionReviewPosterPropsSchema = z.object({
  environment: z.custom<ActionEnvironment>((value) => typeof value === "object" && value !== null),
});
export type ActionReviewPosterProps = z.input<typeof ActionReviewPosterPropsSchema>;

/** Publishes the reviewer's findings, summary and gate review in the findings contract's write order. */
export class ActionReviewPoster implements ReviewPoster {
  private readonly props: z.output<typeof ActionReviewPosterPropsSchema>;

  constructor(props: ActionReviewPosterProps) {
    this.props = ActionReviewPosterPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    try {
      return await this.post(this.props.environment.postInput());
    } catch (error) {
      console.error(`::error::${(error as Error).stack ?? String(error)}`);
      return 1;
    }
  }

  /** The lines changed since the last reviewed head, or `undefined` when that head was not trusted; consumed by the late-finding gate. */
  changesSinceReview(gathered: GatherState): UnifiedDiffChanges | undefined {
    return gathered.changesSinceReview === null ? undefined : UnifiedDiffChanges.parse(gathered.changesSinceReview);
  }

  private async post(input: PostInput): Promise<number> {
    const repo = input.GITHUB_REPOSITORY;
    const log = (line: string): void => console.log(line);
    const client = new FetchGitHubClient({ token: input.GH_TOKEN, apiUrl: input.GITHUB_API_URL, graphqlUrl: input.GITHUB_GRAPHQL_URL, dryRun: input.DRY_RUN, log });
    const pulls = new GitHubPullSnapshotSource({ client, repo });
    const gathered = new JsonGatherStateFile({ directory: input.OUT_DIR }).read();
    if (gathered.skipReason !== "") {
      log(`No review posted: ${gathered.skipReason}`);
      return 0;
    }

    const problems = [...gathered.recovered.problems];
    if (gathered.incompleteReason !== "") problems.push(gathered.incompleteReason);
    const evaluated = await new TranscriptReviewEvaluator({
      client,
      repo,
      pulls,
      log,
      lateFindings,
      lateFindingThreshold: input.LATE_FINDING_THRESHOLD,
    }).evaluate({ gathered, transcriptsDir: join(input.OUT_DIR, "transcripts"), changes: this.changesSinceReview(gathered) });
    problems.push(...evaluated.problems);

    if (await this.headMoved(pulls, gathered, log)) return 0;
    const snapshot = await pulls.snapshot(gathered.prNumber);
    const publisher: ReviewPublisher = new GitHubReviewPublisher({ client, repo, log });
    const published = await publisher.publish({
      snapshot,
      headSha: gathered.headSha,
      botId: gathered.botId,
      recovered: gathered.recovered.records,
      planned: evaluated.records,
      priorEntries: evaluated.review?.prior_findings ?? [],
      outcome: evaluated.outcome,
      requestChanges: input.REQUEST_CHANGES,
      summaryUrl: gathered.summaryUrl,
    });
    problems.push(...published.problems);
    problems.push(...(await this.saveFollowUps({ input, gathered, evaluated, snapshot, client, repo, log })));

    const saver = new GitHubSummarySaver({ client, repo, prNumber: gathered.prNumber, summaryCommentId: gathered.recovered.summaryCommentId });
    const run: PostRun = { input, gathered, evaluated, published, problems, log, client, pulls, saver };
    const finalOutcome: ReviewOutcome = problems.length > 0 || evaluated.usageLimit !== undefined ? "INCOMPLETE" : evaluated.outcome;
    let summary = this.renderSummary(run, finalOutcome);
    const stateSaved = await this.saveSummary(run, summary);
    let gated: ReviewOutcome = stateSaved ? finalOutcome : "INCOMPLETE";
    if (stateSaved) await this.resolveThreads(run);

    if (gated === "APPROVED") {
      const gate = new GitHubFinalGateReview({
        client,
        repo,
        prNumber: gathered.prNumber,
        headSha: gathered.headSha,
        botId: gathered.botId,
        approve: input.APPROVE,
        pulls,
        checks: new GitHubHeadChecksSource({ client, repo, runId: input.GITHUB_RUN_ID }),
        publisher,
        log,
      });
      problems.push(...(await gate.submit(snapshot.reviews)));
      if (problems.length > 0) {
        gated = "INCOMPLETE";
        summary = await this.downgradeSavedSummary(run);
      }
    }

    this.report(run, gated, summary);
    return reviewGate.exitCode(gated, input.FAIL_ON);
  }

  /**
   * Per-PR serialization is the caller's concurrency group; this still refuses to write against a head that moved
   * after the review started, so a stale pass never overwrites the state of a newer one.
   */
  private async headMoved(pulls: PullSnapshotSource, gathered: GatherState, log: (line: string) => void): Promise<boolean> {
    const current = await pulls.pull(gathered.prNumber);
    if (current.head.sha === gathered.headSha) return false;
    log(`::notice::PR head moved from ${gathered.headSha.slice(0, 7)} to ${current.head.sha.slice(0, 7)}; discarding this stale pass`);
    return true;
  }

  /** Merges the deferred findings into the follow-up comment, writing only when the merged bundle differs; problems are returned, not thrown. */
  private async saveFollowUps(run: FollowUpRun): Promise<string[]> {
    const { input, gathered, evaluated, snapshot, log } = run;
    if (evaluated.deferred.length === 0) return [];

    const comment: FollowUpComment = new GitHubFollowUpComment({ client: run.client, repo: run.repo, botId: gathered.botId });
    const existing = comment.read(snapshot);
    if (existing.unreadable) return existing.problems;

    const merge = lateFindings.merge(existing.bundle, evaluated.deferred);
    if (!merge.changed) return [];
    if (input.DRY_RUN) {
      log(`::notice::dry run: would write the follow-up comment with ${evaluated.deferred.length} deferred finding(s): ${merge.fingerprints.join(", ")}`);
      return [];
    }

    const saved = await comment.save(gathered.prNumber, existing.commentId, merge.bundle);
    return saved.saved ? [] : [saved.problem];
  }

  private async saveSummary(run: PostRun, body: string): Promise<boolean> {
    const result = await run.saver.save(body);
    if (!result.saved) run.problems.push(result.problem);
    return result.saved;
  }

  private async resolveThreads(run: PostRun): Promise<void> {
    const unresolved = await threadResolver.resolveThreads(run.client, run.published.resolutions);
    for (const problem of unresolved) run.log(`::warning::${problem}`);
  }

  /** The saved state must not claim APPROVED when the gate review did not land, so the summary is rewritten as INCOMPLETE. */
  private async downgradeSavedSummary(run: PostRun): Promise<string> {
    const summary = this.renderSummary(run, "INCOMPLETE");
    await this.saveSummary(run, summary);
    return summary;
  }

  private renderSummary(run: PostRun, outcome: ReviewOutcome): string {
    const { input, gathered, evaluated, published } = run;
    const { review } = evaluated;
    const coverage = FlightRulesExtensionSchema.safeParse(review?.extensions?.flight_rules);
    const runUrl = input.GITHUB_RUN_ID ? `${input.GITHUB_SERVER_URL}/${input.GITHUB_REPOSITORY}/actions/runs/${input.GITHUB_RUN_ID}` : undefined;

    return summaryRenderer.render({
      outcome,
      headSha: gathered.headSha,
      reviewSummary: review?.summary,
      outcomeReason: review?.outcome_reason,
      remainingRisk: review?.remaining_risk,
      problems: run.problems,
      notes: [...gathered.recovered.notes, ...evaluated.notes],
      records: published.records,
      informational: summaryRenderer.informationalEntries(gathered.recovered.informational, evaluated.added),
      unrecovered: gathered.recovered.unrecovered,
      transitions: published.transitions,
      coverage: coverage.success ? coverage.data : undefined,
      requireFileCoverage: gathered.requireFileCoverage,
      trustedRef: gathered.trustedRef || undefined,
      runUrl,
      model: input.MODEL || undefined,
      usageLimit: evaluated.usageLimit,
      ensemble: evaluated.ensemble,
    });
  }

  private report(run: PostRun, outcome: ReviewOutcome, summary: string): void {
    const { input, problems, log } = run;
    if (input.GITHUB_STEP_SUMMARY) appendFileSync(input.GITHUB_STEP_SUMMARY, `${summary.replace(/<!-- code-review:state [\s\S]*? -->/, "")}\n`);
    for (const problem of problems) log(`::warning::${problem}`);
    log(`Outcome: ${outcome}`);
    if (input.GITHUB_OUTPUT) new GitHubStepOutput({ file: input.GITHUB_OUTPUT }).setLine("outcome", outcome);
  }
}
