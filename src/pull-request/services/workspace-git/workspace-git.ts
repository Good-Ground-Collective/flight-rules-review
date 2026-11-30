import { execFileSync } from "node:child_process";
import { z } from "zod";

/** Reads the checked-out repository the reviewer inspects. */
export interface WorkspaceGit {
  /** Runs a git command in the workspace and returns its trimmed output; a failing command throws. */
  run(args: string[]): string;
  hasCommit(sha: string): boolean;
}

const LocalWorkspaceGitPropsSchema = z.object({
  cwd: z.string().describe("The checked-out repository."),
});
export type LocalWorkspaceGitProps = z.input<typeof LocalWorkspaceGitPropsSchema>;

/** The workspace read through the local `git` executable. */
export class LocalWorkspaceGit implements WorkspaceGit {
  private readonly props: z.output<typeof LocalWorkspaceGitPropsSchema>;

  constructor(props: LocalWorkspaceGitProps) {
    this.props = LocalWorkspaceGitPropsSchema.parse(props);
  }

  run(args: string[]): string {
    return execFileSync("git", args, { cwd: this.props.cwd, encoding: "utf8", maxBuffer: 200_000_000 }).trim();
  }

  hasCommit(sha: string): boolean {
    try {
      this.run(["cat-file", "-e", `${sha}^{commit}`]);
      return true;
    } catch {
      return false;
    }
  }
}
