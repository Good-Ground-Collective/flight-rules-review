import { z } from "zod";
import type { WorkspaceGit } from "#src/action-steps/services/context-gathering/workspace-git.js";
import type { ChangeSet } from "#src/pull-request/models/change-set/change-set.js";
import type { PullFile } from "#src/pull-request/models/wire/pull-request-wire.js";
import { MalformedDiffStatError, UnknownChangeStatusError } from "#src/pull-request/services/git-changes/git-change-set-errors.js";

export interface ChangeSetRequest {
  mergeBase: string;
  headSha: string;
}

/** The files a head changed relative to its merge base, read from git instead of the pull request API. */
export interface GitChangeSet {
  /** Binary files count as zero added and deleted lines, as GitHub reports them. */
  collect(request: ChangeSetRequest): ChangeSet;
}

const LocalGitChangeSetPropsSchema = z.object({
  git: z.custom<WorkspaceGit>((value) => typeof value === "object" && value !== null),
});
export type LocalGitChangeSetProps = z.input<typeof LocalGitChangeSetPropsSchema>;

interface LineCounts {
  additions: number;
  deletions: number;
}

/** A change set computed with `git diff --find-renames` in the local workspace. */
export class LocalGitChangeSet implements GitChangeSet {
  private static readonly statuses: Record<string, string> = { A: "added", D: "removed", M: "modified", T: "modified", R: "renamed", C: "copied" };
  private static readonly numstatRecord = /^(\d+|-)\t(\d+|-)\t(.*)$/s;

  private readonly props: z.output<typeof LocalGitChangeSetPropsSchema>;

  constructor(props: LocalGitChangeSetProps) {
    this.props = LocalGitChangeSetPropsSchema.parse(props);
  }

  collect(request: ChangeSetRequest): ChangeSet {
    const range = [request.mergeBase, request.headSha];
    const counts = this.lineCounts(this.props.git.run(["diff", "--numstat", "-z", "--find-renames", ...range]));
    const files = this.fileStatuses(this.props.git.run(["diff", "--name-status", "-z", "--find-renames", ...range])).map((file) => {
      const { additions, deletions } = counts.get(file.filename) ?? { additions: 0, deletions: 0 };
      return { ...file, additions, deletions };
    });
    const changedLines = files.reduce((total, file) => total + file.additions + file.deletions, 0);
    return { files, changedLines };
  }

  private fileStatuses(output: string): Omit<PullFile, "additions" | "deletions">[] {
    const tokens = output.split("\0").filter((token) => token !== "");
    const files: Omit<PullFile, "additions" | "deletions">[] = [];
    for (let index = 0; index < tokens.length; ) {
      const letter = tokens[index++]!;
      const moved = letter.startsWith("R") || letter.startsWith("C");
      const previous = moved ? tokens[index++]! : undefined;
      const filename = tokens[index++]!;
      const status = LocalGitChangeSet.statuses[letter.charAt(0)];
      if (status === undefined) throw new UnknownChangeStatusError({ status: letter, path: filename });
      files.push(previous === undefined ? { filename, status } : { filename, status, previous_filename: previous });
    }
    return files;
  }

  private lineCounts(output: string): Map<string, LineCounts> {
    const tokens = output.split("\0").filter((token) => token !== "");
    const counts = new Map<string, LineCounts>();
    for (let index = 0; index < tokens.length; ) {
      const token = tokens[index++]!;
      const record = LocalGitChangeSet.numstatRecord.exec(token);
      if (record === null) throw new MalformedDiffStatError({ output: token });
      const renamed = record[3] === "";
      if (renamed) index++;
      const path = renamed ? tokens[index++]! : record[3]!;
      counts.set(path, { additions: this.lines(record[1]!), deletions: this.lines(record[2]!) });
    }
    return counts;
  }

  private lines(count: string): number {
    return count === "-" ? 0 : Number(count);
  }
}
