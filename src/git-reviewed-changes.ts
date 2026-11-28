import { execFileSync } from "node:child_process";
import { UnifiedDiffChanges } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";

const GitReviewedChangesPropsSchema = z.strictObject({
  /** The checkout holding the reviewed and current heads. */
  cwd: z.string().min(1),
});
export type GitReviewedChangesProps = z.input<typeof GitReviewedChangesPropsSchema>;

const ShaSchema = z.string().regex(/^[0-9a-f]{40,64}$/);

/** The lines that changed between the last reviewed head and the current head, read from the local checkout. */
export class GitReviewedChanges {
  private readonly props: z.output<typeof GitReviewedChangesPropsSchema>;

  constructor(props: GitReviewedChangesProps) {
    this.props = GitReviewedChangesPropsSchema.parse(props);
  }

  /**
   * The `-U0` unified diff from `last` to `head`, an empty string when nothing changed, or `null` when
   * `last` is not a local commit or is not an ancestor of `head` (so the diff cannot be trusted).
   */
  diff(last: string, head: string): string | null {
    const lastSha = ShaSchema.safeParse(last);
    const headSha = ShaSchema.safeParse(head);
    if (!lastSha.success || !headSha.success) return null;
    if (!this.succeeds(["cat-file", "-e", `${lastSha.data}^{commit}`])) return null;
    if (!this.succeeds(["merge-base", "--is-ancestor", lastSha.data, headSha.data])) return null;
    const text = this.run([
      "diff",
      "--src-prefix=a/",
      "--dst-prefix=b/",
      "--no-color",
      "--no-ext-diff",
      "-U0",
      "--find-renames",
      lastSha.data,
      headSha.data,
    ]);
    return text === "" || text.endsWith("\n") ? text : `${text}\n`;
  }

  /** The change index for a diff recorded in `gather-state.json`; `undefined` when the diff is unknown (`null`). */
  static index(text: string | null): UnifiedDiffChanges | undefined {
    return text === null ? undefined : UnifiedDiffChanges.parse(text);
  }

  private run(args: string[]): string {
    return execFileSync("git", args, { cwd: this.props.cwd, encoding: "utf8", maxBuffer: 200_000_000, stdio: ["ignore", "pipe", "pipe"] });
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
