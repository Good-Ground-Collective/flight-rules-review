import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { FileReviewPolicy } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { GatherState } from "#src/action-steps/models/gather-state/gather-state.js";
import { GitChangeHistory } from "#src/action-steps/services/context-gathering/change-history.js";
import { AuthorityCommenterDirectory } from "#src/action-steps/services/context-gathering/commenter-directory.js";
import { GitHubCommitsSince } from "#src/action-steps/services/context-gathering/commits-since.js";
import { ReviewerContextFiles, type ContextFiles } from "#src/action-steps/services/context-gathering/context-files.js";
import { ManualReviewRefusedError, MissingCommitError, WorkspaceHeadMismatchError } from "#src/action-steps/services/context-gathering/gather-errors.js";
import { ThreadedPriorFindings } from "#src/action-steps/services/context-gathering/prior-findings.js";
import { skipReasons } from "#src/action-steps/services/context-gathering/skip-reasons.js";
import { JsonGatherStateFile, type GatherStateFile } from "#src/action-steps/services/gather-state/gather-state-file.js";
import { jsonQuoter } from "#src/action-steps/services/json-quoting/json-quoter.js";
import { reviewerPrompt } from "#src/action-steps/services/prompt-rendering/reviewer-prompt.js";
import { GitHubStepOutput, type StepOutput } from "#src/action-steps/services/step-output/step-output.js";
import type { AuthorityPolicy } from "#src/authority/models/policy/authority-policy.js";
import { GitHubCommenterAuthorityResolver } from "#src/authority/services/commenter-authority-resolver/commenter-authority-resolver.js";
import { decisionAuthority } from "#src/authority/services/decision-authority/decision-authority.js";
import { checksFile } from "#src/ci/services/checks-file/checks-file.js";
import { GitHubHeadChecksSource, type HeadChecks } from "#src/ci/services/head-checks/head-checks-source.js";
import type { GatherInput } from "#src/config/schemas/action-inputs/action-input-schemas.js";
import type { ActionEnvironment } from "#src/config/services/action-environment/action-environment.js";
import { decisionOwnerParser } from "#src/config/services/decision-owners/decision-owner-parser.js";
import { FetchGitHubClient, type GitHubClient } from "#src/github/services/client/client.js";
import type { GitHubUser, IssueComment } from "#src/pull-request/models/wire/pull-request-wire.js";
import type { PullSnapshot } from "#src/pull-request/models/snapshot/pull-snapshot.js";
import { headPaths } from "#src/pull-request/services/head-paths/head-paths.js";
import { GitHubPullSnapshotSource } from "#src/pull-request/services/snapshot/pull-snapshot-source.js";
import { GitReviewedChanges, type ReviewedChanges } from "#src/pull-request/services/reviewed-changes/reviewed-changes.js";
import { LocalWorkspaceGit, type WorkspaceGit } from "#src/pull-request/services/workspace-git/workspace-git.js";
import { FOLLOW_UP_MARKER } from "#src/review/publishing/models/follow-up-marker/follow-up-marker.js";
import { stateRecovery } from "#src/review/state/services/recovery/state-recovery.js";
import { strictMode } from "#src/review/result/services/strict-mode/strict-mode.js";

interface GatherRun {
  input: GatherInput;
  client: GitHubClient;
  snapshot: PullSnapshot;
  bot: GitHubUser;
  contextDir: string;
  state: GatherState;
  reviewedChanges: ReviewedChanges;
  files: ContextFiles;
  output: StepOutput;
  stateFile: GatherStateFile;
}

/** The first workflow step: gathers everything the reviewer may read and decides whether a review runs at all. */
export interface ReviewContextGatherer {
  /** Gathers the review context and returns the process exit code; a failure is reported as an `::error::` line and exit code 1. */
  run(): Promise<number>;
}

const ActionReviewContextGathererPropsSchema = z.object({
  environment: z.custom<ActionEnvironment>((value) => typeof value === "object" && value !== null),
});
export type ActionReviewContextGathererProps = z.input<typeof ActionReviewContextGathererPropsSchema>;

/** Gathers the review context from GitHub and the checkout, and writes `gather-state.json` for the post step. */
export class ActionReviewContextGatherer implements ReviewContextGatherer {
  private readonly props: z.output<typeof ActionReviewContextGathererPropsSchema>;

  constructor(props: ActionReviewContextGathererProps) {
    this.props = ActionReviewContextGathererPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    try {
      await this.gather(this.props.environment.gatherInput());
      return 0;
    } catch (error) {
      console.error(`::error::${(error as Error).message}`);
      return 1;
    }
  }

  private async gather(input: GatherInput): Promise<void> {
    const repo = input.GITHUB_REPOSITORY;
    const client = new FetchGitHubClient({ token: input.GH_TOKEN, apiUrl: input.GITHUB_API_URL, graphqlUrl: input.GITHUB_GRAPHQL_URL });
    const contextDir = join(input.OUT_DIR, "context");
    mkdirSync(contextDir, { recursive: true });
    await this.requireWriteAccessForManualReview(client, input);

    const bot = await client.get<GitHubUser>(`/users/${encodeURIComponent(`${input.APP_SLUG}[bot]`)}`);
    const snapshot = await new GitHubPullSnapshotSource({ client, repo }).snapshot(input.PR_NUMBER);
    const run: GatherRun = {
      input,
      client,
      snapshot,
      bot,
      contextDir,
      state: this.initialState(input, snapshot, bot),
      reviewedChanges: new GitReviewedChanges({ cwd: input.WORKSPACE }),
      files: new ReviewerContextFiles({ directory: contextDir }),
      output: new GitHubStepOutput({ file: input.GITHUB_OUTPUT }),
      stateFile: new JsonGatherStateFile({ directory: input.OUT_DIR }),
    };

    if (run.state.skipReason !== "") {
      console.log(`Skipping review: ${run.state.skipReason}`);
      return this.finish(run);
    }
    run.state.changesSinceReview = this.changesSinceReview(run);
    run.state.incompleteReason = this.incompleteReason(snapshot, input.MAX_CHANGED_LINES);
    if (run.state.incompleteReason !== "") return this.finish(run);

    await this.writeContext(run);
    this.publishPrompt(run);
    this.finish(run);
  }

  private async requireWriteAccessForManualReview(client: GitHubClient, input: GatherInput): Promise<void> {
    if (input.EVENT_NAME !== "issue_comment") return;
    const { permission } = await client.get<{ permission: string }>(
      `/repos/${input.GITHUB_REPOSITORY}/collaborators/${encodeURIComponent(input.SENDER_LOGIN)}/permission`,
    );
    if (!["admin", "maintain", "write"].includes(permission)) throw new ManualReviewRefusedError({ login: input.SENDER_LOGIN, permission });
  }

  private initialState(input: GatherInput, snapshot: PullSnapshot, bot: GitHubUser): GatherState {
    const pull = snapshot.pull;
    const policy: AuthorityPolicy = {
      owners: decisionOwnerParser.parse(input.DECISION_OWNERS),
      requireMapping: input.REQUIRE_DECISION_MAPPING,
    };
    const recovered = stateRecovery.recover(snapshot, [bot.id]);
    const summary = snapshot.issueComments.find((comment) => comment.id === recovered.summaryCommentId);

    return {
      prNumber: pull.number,
      headSha: pull.head.sha,
      botId: bot.id,
      run: false,
      skipReason: skipReasons.reasonFor({
        snapshot,
        repo: input.GITHUB_REPOSITORY,
        skipLabel: input.SKIP_LABEL,
        expectedHeadSha: input.EXPECTED_HEAD_SHA,
      }),
      incompleteReason: "",
      trustedRef: "",
      charters: [],
      tierA: [],
      requireFileCoverage: input.REQUIRE_FILE_COVERAGE,
      changedPaths: headPaths.of(snapshot.files),
      policy,
      recovered,
      summaryUrl: summary?.html_url ?? pull.html_url,
      changesSinceReview: null,
    };
  }

  /** A head recorded by an INCOMPLETE pass is never trusted: the reviewer may not have run, so no code is known to have been seen. */
  private changesSinceReview(run: GatherRun): string | null {
    const last = run.state.recovered.state;
    if (last === undefined || last.outcome === "INCOMPLETE") return null;
    return run.reviewedChanges.diff(last.sha, run.snapshot.pull.head.sha);
  }

  private incompleteReason(snapshot: PullSnapshot, maxChangedLines: number): string {
    const pull = snapshot.pull;
    const changedLines = pull.additions + pull.deletions;
    if (snapshot.files.length !== pull.changed_files)
      return `GitHub listed ${snapshot.files.length} of the PR's ${pull.changed_files} changed files (the file list caps at 3000); split the PR`;
    if (changedLines > maxChangedLines)
      return `the PR changes ${changedLines} lines, above the ${maxChangedLines}-line review limit; split it into smaller PRs`;
    return "";
  }

  private async writeContext(run: GatherRun): Promise<void> {
    const { input, client, snapshot, bot, state, files } = run;
    const pull = snapshot.pull;
    const repo = input.GITHUB_REPOSITORY;
    const headSha = pull.head.sha;
    const defaultBranch = pull.base.repo.default_branch;
    const git = new LocalWorkspaceGit({ cwd: input.WORKSPACE });

    state.trustedRef = await this.verifyCheckout(git, client, run);
    const mergeBase = git.run(["merge-base", pull.base.sha, headSha]);
    files.writeDiff(git.run(["diff", "--no-color", "--find-renames", mergeBase, headSha]));
    files.writeHistory(new GitChangeHistory({ git }).collect({ mergeBase, headSha, files: snapshot.files }));
    this.writeReviewPolicy(run, defaultBranch);

    const users: GitHubUser[] = [
      ...snapshot.issueComments.map((comment) => comment.user),
      ...snapshot.reviewComments.map((comment) => comment.user),
      ...snapshot.reviews.map((review) => review.user),
    ].filter((user): user is GitHubUser => user !== null);
    const authority = await new GitHubCommenterAuthorityResolver({ client, repo, policy: state.policy }).resolve(pull.user.id, users);
    const directory = new AuthorityCommenterDirectory({ authority });

    const commitsSince = await new GitHubCommitsSince({ client, repo }).describe(state.recovered.state?.sha, headSha);
    files.writePriorFindings(new ThreadedPriorFindings().build({ snapshot, recovered: state.recovered, directory, commitsSince }));
    files.writeConversation({
      issueComments: snapshot.issueComments
        .filter((comment) => comment.id !== state.recovered.summaryCommentId && !this.isFollowUpComment(comment, bot.id))
        .map((comment) => ({
          commentId: comment.id,
          url: comment.html_url,
          createdAt: comment.created_at,
          author: directory.person(comment.user),
          body: comment.body,
        })),
      reviews: snapshot.reviews
        .filter((review) => review.user?.id !== bot.id && review.body)
        .map((review) => ({ reviewId: review.id, state: review.state, url: review.html_url, author: directory.person(review.user), body: review.body })),
    });
    files.writePullRequest({
      repository: repo,
      number: pull.number,
      url: pull.html_url,
      title: pull.title,
      body: pull.body,
      author: { login: pull.user.login, id: pull.user.id },
      head: { ref: pull.head.ref, sha: headSha },
      base: { ref: pull.base.ref, sha: pull.base.sha, mergeBase, defaultBranch },
      stacked: pull.base.ref !== defaultBranch,
      changedLines: pull.additions + pull.deletions,
      files: snapshot.files.map((file) => ({
        filename: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        previousFilename: file.previous_filename,
      })),
    });
    files.writeChecks(checksFile.build(await this.loadChecks(client, input, headSha), headSha, new Date().toISOString()));
    files.writeAuthority({ policyDescription: decisionAuthority.describePolicy(state.policy, pull.user.login), commenters: authority });
  }

  private isFollowUpComment(comment: IssueComment, botId: number): boolean {
    return comment.user?.id === botId && (comment.body ?? "").trimStart().startsWith(FOLLOW_UP_MARKER);
  }

  private async verifyCheckout(git: WorkspaceGit, client: GitHubClient, run: GatherRun): Promise<string> {
    const pull = run.snapshot.pull;
    const headSha = pull.head.sha;
    if (git.run(["rev-parse", "HEAD"]) !== headSha) throw new WorkspaceHeadMismatchError({ headSha });

    const trusted = await client.get<{ commit: { sha: string } }>(
      `/repos/${run.input.GITHUB_REPOSITORY}/branches/${encodeURIComponent(pull.base.repo.default_branch)}`,
    );
    for (const sha of [trusted.commit.sha, pull.base.sha]) if (!git.hasCommit(sha)) throw new MissingCommitError({ sha });
    return trusted.commit.sha;
  }

  private writeReviewPolicy(run: GatherRun, defaultBranch: string): void {
    const { input, state, snapshot, files } = run;
    const policy = new FileReviewPolicy({ home: join(input.KIT_HOME, "flight-rules") });
    const loaded = policy.load({ paths: snapshot.files.map((file) => file.filename) });
    state.charters = loaded.charters.map((charter) => charter.id);
    state.tierA = loaded.tierA;
    const rules = policy.repository({ cwd: input.WORKSPACE, trustedRef: state.trustedRef, contextPath: input.CONTEXT_PATH });

    files.writeReviewMaterials(loaded);
    files.writeRepositoryRules({ trustedRef: state.trustedRef, defaultBranch, rules });
  }

  /** A missing Checks permission or an API outage leaves CI unverified for the reviewer instead of stopping the review. */
  private async loadChecks(client: GitHubClient, input: GatherInput, headSha: string): Promise<HeadChecks | Error> {
    try {
      return await new GitHubHeadChecksSource({ client, repo: input.GITHUB_REPOSITORY, runId: input.GITHUB_RUN_ID }).load(headSha);
    } catch (error) {
      console.log(`::warning::could not read CI state for the reviewer: ${(error as Error).message}`);
      return error as Error;
    }
  }

  private publishPrompt(run: GatherRun): void {
    const { input, state, snapshot } = run;
    const prompt = reviewerPrompt.render({
      kitHome: input.KIT_HOME,
      prNumber: snapshot.pull.number,
      repository: input.GITHUB_REPOSITORY,
      contextDir: run.contextDir,
      trustedRef: state.trustedRef,
      headSha: snapshot.pull.head.sha,
      requireFileCoverage: state.requireFileCoverage,
    });
    state.run = true;
    run.output.set("prompt", prompt);
    run.output.set("schema", jsonQuoter.quote(strictMode.reviewerSchema({ kitHome: input.KIT_HOME, requireFileCoverage: state.requireFileCoverage })));
  }

  private finish(run: GatherRun): void {
    const { state, output } = run;
    run.stateFile.write(state);
    output.set("run", String(state.run));
    output.set("skip", String(state.skipReason !== ""));
    output.set("head_sha", state.headSha);
    output.set("context_dir", run.contextDir);
  }
}
