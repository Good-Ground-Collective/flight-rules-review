import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { FileReviewPolicy } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import type { HistoricGather } from "#src/action-steps/models/historic-gather/historic-gather.js";
import { GitChangeHistory } from "#src/action-steps/services/context-gathering/change-history.js";
import { ReviewerContextFiles, type ContextFiles } from "#src/action-steps/services/context-gathering/context-files.js";
import { WorkspaceHeadMismatchError } from "#src/action-steps/services/context-gathering/gather-errors.js";
import { PassSettingsSchema } from "#src/action-steps/schemas/pass-settings/pass-settings-schema.js";
import { HistoricMissingCommitError } from "#src/action-steps/services/historic-gathering/historic-gather-errors.js";
import { reviewPassPlanner } from "#src/action-steps/services/pass-planning/review-pass-planner.js";
import { decisionAuthority } from "#src/authority/services/decision-authority/decision-authority.js";
import { checksFile } from "#src/ci/services/checks-file/checks-file.js";
import type { ChangeSet } from "#src/pull-request/models/change-set/change-set.js";
import { LocalGitChangeSet } from "#src/pull-request/services/git-changes/git-change-set.js";
import { headPaths } from "#src/pull-request/services/head-paths/head-paths.js";
import { LocalWorkspaceGit, type WorkspaceGit } from "#src/pull-request/services/workspace-git/workspace-git.js";
import { strictMode } from "#src/review/result/services/strict-mode/strict-mode.js";

/** Gathers the reviewer's context for a recorded head and base straight from git, with no pull request and no GitHub access. */
export interface HistoricReviewContextGatherer {
  /** The workspace must be checked out at `headSha`; a head that is not, or a commit the history lacks, throws. */
  gather(): HistoricGather;
}

const GitHistoricReviewContextGathererPropsSchema = z.object({
  workspace: z.string().describe("The repository checked out at the recorded head."),
  baseSha: z.string().describe("The commit the change is reviewed against; also the trusted source of the repository rules."),
  headSha: z.string(),
  repository: z.string().describe("The repository as owner/name."),
  kitHome: z.string().describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  outDir: z.string().describe("Where the `context` directory is written."),
  contextPath: z.string().describe("The repository's own review rules file, read at the base commit."),
  maxChangedLines: z.number().int().positive(),
  title: z.string().describe("The title the reviewer sees in place of a pull request title."),
  body: z.string().nullable().describe("The description the reviewer sees in place of a pull request description."),
  requireFileCoverage: z.boolean().describe("Ask the reviewer for file coverage and require it in the schema, as the action's `require-file-coverage` input does."),
  passSettings: PassSettingsSchema.describe("The primary pass and the lens passes that follow it, planned the way the action's gather step plans them."),
});
export type GitHistoricReviewContextGathererProps = z.input<typeof GitHistoricReviewContextGathererPropsSchema>;

/** Writes the same context directory as the live gatherer; what only GitHub can supply is empty or marked unavailable. */
export class GitHistoricReviewContextGatherer implements HistoricReviewContextGatherer {
  private static readonly recordedHead = "recorded-head";
  private static readonly recordedBase = "recorded-base";

  private readonly props: z.output<typeof GitHistoricReviewContextGathererPropsSchema>;

  constructor(props: GitHistoricReviewContextGathererProps) {
    this.props = GitHistoricReviewContextGathererPropsSchema.parse(props);
  }

  gather(): HistoricGather {
    const { workspace, baseSha, headSha, outDir, maxChangedLines } = this.props;
    const git = new LocalWorkspaceGit({ cwd: workspace });
    this.verifyCheckout(git);

    const contextDir = join(outDir, "context");
    mkdirSync(contextDir, { recursive: true });
    const mergeBase = git.run(["merge-base", baseSha, headSha]);
    const changes = new LocalGitChangeSet({ git }).collect({ mergeBase, headSha });
    const gathered: HistoricGather = { headSha, baseSha, mergeBase, trustedRef: baseSha, contextDir, passes: [], schema: {}, charters: [], tierA: [], requireFileCoverage: this.props.requireFileCoverage, changedPaths: headPaths.of(changes.files), changedLines: changes.changedLines, incompleteReason: "" };
    if (changes.changedLines > maxChangedLines) return { ...gathered, incompleteReason: this.tooLarge(changes.changedLines) };

    const files = new ReviewerContextFiles({ directory: contextDir });
    const policy = this.writeReviewPolicy(files, changes);
    this.writeChange(files, git, changes, mergeBase);
    this.writeGitHubSubstitutes(files, changes, mergeBase);
    return {
      ...gathered,
      passes: reviewPassPlanner.plan({
        settings: this.props.passSettings,
        kitHome: this.props.kitHome,
        outDir: this.props.outDir,
        prNumber: 0,
        repository: this.props.repository,
        contextDir,
        trustedRef: baseSha,
        headSha,
        requireFileCoverage: this.props.requireFileCoverage,
      }),
      schema: strictMode.reviewerSchema({ kitHome: this.props.kitHome, requireFileCoverage: this.props.requireFileCoverage }),
      charters: policy.charters,
      tierA: policy.tierA,
    };
  }

  private tooLarge(changedLines: number): string {
    return `the recorded change touches ${changedLines} lines, above the ${this.props.maxChangedLines}-line review limit`;
  }

  private verifyCheckout(git: WorkspaceGit): void {
    const { baseSha, headSha } = this.props;
    if (git.run(["rev-parse", "HEAD"]) !== headSha) throw new WorkspaceHeadMismatchError({ headSha });
    if (!git.hasCommit(baseSha)) throw new HistoricMissingCommitError({ sha: baseSha });
  }

  private writeReviewPolicy(files: ContextFiles, changes: ChangeSet): { charters: string[]; tierA: string[] } {
    const { kitHome, workspace, baseSha, contextPath } = this.props;
    const policy = new FileReviewPolicy({ home: join(kitHome, "flight-rules") });
    const loaded = policy.load({ paths: changes.files.map((file) => file.filename) });
    const rules = policy.repository({ cwd: workspace, trustedRef: baseSha, contextPath });

    files.writeReviewMaterials(loaded);
    files.writeRepositoryRules({ trustedRef: baseSha, defaultBranch: GitHistoricReviewContextGatherer.recordedBase, rules });
    return { charters: loaded.charters.map((charter) => charter.id), tierA: loaded.tierA };
  }

  private writeChange(files: ContextFiles, git: WorkspaceGit, changes: ChangeSet, mergeBase: string): void {
    const { headSha } = this.props;
    files.writeDiff(git.run(["diff", "--no-color", "--find-renames", mergeBase, headSha]));
    files.writeHistory(new GitChangeHistory({ git }).collect({ mergeBase, headSha, files: changes.files }));
  }

  private writeGitHubSubstitutes(files: ContextFiles, changes: ChangeSet, mergeBase: string): void {
    const { repository, baseSha, headSha, title, body } = this.props;
    files.writePriorFindings({ commitsSince: "first review of this change", recoveryNotes: [], records: [] });
    files.writeConversation({ issueComments: [], reviews: [] });
    files.writePullRequest({
      repository,
      number: 0,
      url: "",
      title,
      body,
      author: { login: "unknown", id: 0 },
      head: { ref: GitHistoricReviewContextGatherer.recordedHead, sha: headSha },
      base: { ref: GitHistoricReviewContextGatherer.recordedBase, sha: baseSha, mergeBase, defaultBranch: GitHistoricReviewContextGatherer.recordedBase },
      stacked: false,
      changedLines: changes.changedLines,
      files: changes.files.map((file) => ({
        filename: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        previousFilename: file.previous_filename,
      })),
    });
    files.writeChecks(checksFile.notCollected("this review covers a recorded head, not a live pull request", headSha, new Date().toISOString()));
    files.writeAuthority({ policyDescription: decisionAuthority.describePolicy({ owners: {}, requireMapping: true }, "unknown"), commenters: [] });
  }
}
