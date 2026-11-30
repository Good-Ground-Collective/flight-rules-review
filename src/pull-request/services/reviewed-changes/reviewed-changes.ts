import { execFileSync } from "node:child_process";
import { z } from "zod";

/** The lines that changed between the last reviewed head and the current head. */
export interface ReviewedChanges {
  /**
   * The `-U0` unified diff from `last` to `head`, an empty string when nothing changed, or `null` when the diff cannot be trusted:
   * `last` is not a local commit, is not an ancestor of `head`, or git failed to produce the diff.
   */
  diff(last: string, head: string): string | null;
}

const GitReviewedChangesPropsSchema = z.strictObject({
  cwd: z.string().min(1).describe("The checkout holding the reviewed and current heads."),
});
export type GitReviewedChangesProps = z.input<typeof GitReviewedChangesPropsSchema>;

const ShaSchema = z.string().regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/);

/** The changes since the last reviewed head, read with the local `git` executable. */
export class GitReviewedChanges implements ReviewedChanges {
  private static readonly maxGitOutputBytes = 200_000_000;

  private readonly props: z.output<typeof GitReviewedChangesPropsSchema>;

  constructor(props: GitReviewedChangesProps) {
    this.props = GitReviewedChangesPropsSchema.parse(props);
  }

  diff(last: string, head: string): string | null {
    const lastSha = ShaSchema.safeParse(last);
    const headSha = ShaSchema.safeParse(head);
    if (!lastSha.success || !headSha.success) return null;

    if (!this.succeeds(["cat-file", "-e", `${lastSha.data}^{commit}`])) return null;
    if (!this.succeeds(["merge-base", "--is-ancestor", lastSha.data, headSha.data])) return null;

    let text: string;
    try {
      text = this.run(["diff", "--src-prefix=a/", "--dst-prefix=b/", "--no-color", "--no-ext-diff", "-U0", "--find-renames", lastSha.data, headSha.data]);
    } catch {
      return null;
    }

    return text === "" || text.endsWith("\n") ? text : `${text}\n`;
  }

  private run(args: string[]): string {
    return execFileSync("git", args, { cwd: this.props.cwd, encoding: "utf8", maxBuffer: GitReviewedChanges.maxGitOutputBytes, stdio: ["ignore", "pipe", "pipe"] });
  }

  private succeeds(args: string[]): boolean {
    try {
      this.run(args);
      return true;
    } catch {
      return false;
    }
  }
}
