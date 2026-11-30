import { z } from "zod";
import type { ChangeHistoryInput } from "#src/action-steps/services/context-gathering/context-files.js";
import type { WorkspaceGit } from "#src/action-steps/services/context-gathering/workspace-git.js";
import type { PullFile } from "#src/pull-request/models/wire/pull-request-wire.js";

export interface ChangeHistoryRequest {
  mergeBase: string;
  headSha: string;
  files: PullFile[];
}

/** The commits of a pull request and what happened to each changed file before it. */
export interface ChangeHistory {
  collect(request: ChangeHistoryRequest): ChangeHistoryInput;
}

const GitChangeHistoryPropsSchema = z.object({
  git: z.custom<WorkspaceGit>((value) => typeof value === "object" && value !== null),
});
export type GitChangeHistoryProps = z.input<typeof GitChangeHistoryPropsSchema>;

/** History read from the checkout: the PR's own commits, and the last five commits of each changed file (at most 200 files). */
export class GitChangeHistory implements ChangeHistory {
  private static readonly maxFiles = 200;
  private readonly props: z.output<typeof GitChangeHistoryPropsSchema>;

  constructor(props: GitChangeHistoryProps) {
    this.props = GitChangeHistoryPropsSchema.parse(props);
  }

  collect(request: ChangeHistoryRequest): ChangeHistoryInput {
    const { git } = this.props;
    const { mergeBase, headSha } = request;
    const commitLog = git.run(["log", "--no-color", "--stat", "--format=commit %H%nAuthor: %an%nDate: %ad%n%n%B", `${mergeBase}..${headSha}`]);
    const files = request.files
      .filter((file) => file.status !== "added")
      .slice(0, GitChangeHistory.maxFiles)
      .map((file) => {
        const path = file.previous_filename ?? file.filename;
        return { path, log: this.fileLog(path, mergeBase) };
      });
    return { mergeBase, headSha, commitLog, files };
  }

  private fileLog(path: string, mergeBase: string): string {
    try {
      return this.props.git.run(["log", "--no-color", "-n", "5", "--format=%h %ad %s", "--date=short", mergeBase, "--", path]);
    } catch {
      return "";
    }
  }
}
