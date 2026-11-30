import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { BuiltCase } from "#src/eval/models/built-case/built-case.js";
import {
  BaseShaMismatchError,
  CloneFailedError,
  FetchFailedError,
  HeadShaMismatchError,
  PatchDoesNotApplyError,
  SourceCommitUnreachableError,
} from "#src/eval/services/case-builder/case-builder-errors.js";
import { DiffBuildChecks } from "#src/eval/services/case-builder/diff-build-checks.js";
import type { CaseStore } from "#src/eval/services/case-store/case-store.js";
import { LocalWorkspaceGit, type WorkspaceGit } from "#src/pull-request/services/workspace-git/workspace-git.js";

export interface BuildOptions {
  /** Writes the rebuilt head into the case instead of requiring it to match the recorded one. */
  record?: boolean;
}

/** Recreates a planted case's head commit from its public source commit and plant patch. */
export interface PlantedCaseBuilder {
  /** Same case, same head: the commit's message, identity, dates and parent are all fixed. */
  build(caseId: string, options?: BuildOptions): BuiltCase;
}

const CachedClonePlantedCaseBuilderPropsSchema = z.object({
  store: z.custom<CaseStore>((value) => typeof value === "object" && value !== null).describe("Where the cases are read from."),
  cacheDir: z.string().min(1).describe("Holds one blobless clone per source repository and one worktree per case."),
  remoteBaseUrl: z.string().min(1).default("https://github.com/").describe("Prefix of the source repository's clone URL, ending in a slash."),
  gitPassthrough: z
    .object({ PATH: z.string().optional(), HOME: z.string().optional() })
    .describe("The only inherited environment `commit-tree` sees; it fixes the rest so the head is reproducible."),
});
export type CachedClonePlantedCaseBuilderProps = z.input<typeof CachedClonePlantedCaseBuilderPropsSchema>;

/** Builds cases in worktrees of a blobless clone that is cached between runs. */
export class CachedClonePlantedCaseBuilder implements PlantedCaseBuilder {
  private static readonly evalIdentity = { name: "flight-rules-review eval", email: "eval@flight-rules-review.invalid" };

  private readonly props: z.output<typeof CachedClonePlantedCaseBuilderPropsSchema>;
  private readonly buildChecks = new DiffBuildChecks();

  constructor(props: CachedClonePlantedCaseBuilderProps) {
    this.props = CachedClonePlantedCaseBuilderPropsSchema.parse(props);
  }

  build(caseId: string, options: BuildOptions = {}): BuiltCase {
    const plantedCase = this.props.store.load(caseId);
    const { repo, base_sha: baseSha } = plantedCase.eval;
    const sourceSha = plantedCase.source.commitSha;
    const patchPath = this.props.store.patchPath(caseId);

    const cache = new LocalWorkspaceGit({ cwd: this.ensureClone(repo) });
    this.requireCommit({ cache, caseId, repo, sha: sourceSha });
    const firstParent = cache.run(["rev-parse", `${sourceSha}^1`]);
    if (firstParent !== baseSha) throw new BaseShaMismatchError({ caseId, expected: baseSha, actual: firstParent });

    const workspace = this.addWorktree(cache, caseId, sourceSha);
    const git = new LocalWorkspaceGit({ cwd: workspace });
    this.applyPatch(git, caseId, patchPath);
    const headSha = this.commitPlantedTree({ git, workspace, cache, sourceSha, baseSha });

    if (!options.record && headSha !== plantedCase.eval.head_sha) {
      throw new HeadShaMismatchError({ caseId, expected: plantedCase.eval.head_sha, actual: headSha });
    }
    git.run(["reset", "--hard", headSha]);

    this.buildChecks.verify({ plantedCase, patch: readFileSync(patchPath, "utf8"), workspace, headSha });
    if (options.record) this.props.store.recordHeadSha(caseId, headSha);

    return { workspace, baseSha, headSha, pull: plantedCase.pull };
  }

  private ensureClone(repo: string): string {
    const cloneDir = join(this.props.cacheDir, "clones", repo.replace("/", "__"));
    if (!existsSync(join(cloneDir, ".git"))) {
      mkdirSync(cloneDir, { recursive: true });
      this.cloneInto(repo, cloneDir);
    }
    return cloneDir;
  }

  private cloneInto(repo: string, cloneDir: string): void {
    try {
      execFileSync("git", ["clone", "--filter=blob:none", "--no-checkout", `${this.props.remoteBaseUrl}${repo}`, cloneDir], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      throw new CloneFailedError({ repo, detail: error instanceof Error ? error.message : String(error) });
    }
  }

  private requireCommit(context: { cache: WorkspaceGit; caseId: string; repo: string; sha: string }): void {
    const { cache, caseId, repo, sha } = context;
    if (cache.hasCommit(sha)) return;

    try {
      cache.run(["fetch", "--filter=blob:none", "origin"]);
    } catch (error) {
      throw new FetchFailedError({ repo, detail: error instanceof Error ? error.message : String(error) });
    }
    if (!cache.hasCommit(sha)) throw new SourceCommitUnreachableError({ caseId, repo, sha });
  }

  private addWorktree(cache: WorkspaceGit, caseId: string, sourceSha: string): string {
    const workspace = join(this.props.cacheDir, "workspaces", caseId);
    rmSync(workspace, { recursive: true, force: true });
    mkdirSync(join(this.props.cacheDir, "workspaces"), { recursive: true });
    cache.run(["worktree", "prune"]);
    cache.run(["worktree", "add", "--detach", workspace, sourceSha]);
    return workspace;
  }

  private applyPatch(git: WorkspaceGit, caseId: string, patchPath: string): void {
    try {
      git.run(["-c", "core.autocrlf=false", "apply", "--index", patchPath]);
    } catch (error) {
      throw new PatchDoesNotApplyError({ caseId, detail: error instanceof Error ? error.message : String(error) });
    }
  }

  /** Commits the patched tree on the case's base with the source commit's message and a fixed identity and dates. */
  private commitPlantedTree(context: { git: WorkspaceGit; workspace: string; cache: WorkspaceGit; sourceSha: string; baseSha: string }): string {
    const { git, workspace, cache, sourceSha, baseSha } = context;
    const { name, email } = CachedClonePlantedCaseBuilder.evalIdentity;
    const date = `@${cache.run(["log", "-1", "--format=%ct", sourceSha])} +0000`;
    const { PATH, HOME } = this.props.gitPassthrough;
    const inherited = { ...(PATH === undefined ? {} : { PATH }), ...(HOME === undefined ? {} : { HOME }) };

    return execFileSync(
      "git",
      ["-C", workspace, "-c", "commit.gpgSign=false", "-c", "i18n.commitEncoding=UTF-8", "commit-tree", "--no-gpg-sign", git.run(["write-tree"]), "-p", baseSha, "-F", "-"],
      {
        encoding: "utf8",
        input: `${cache.run(["log", "-1", "--format=%B", sourceSha])}\n`,
        env: { ...inherited, GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_COMMITTER_DATE: date },
      },
    ).trim();
  }
}
