import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

/** Words a usage limit for PR readers. */
export interface UsageLimitNotice {
  /** The alert title for the summary comment. */
  readonly title: string;
  /** One line for logs and warnings. */
  describe(limit: UsageLimit): string;
  /** Markdown lines for the body of the summary alert, without the `> ` quote prefix. */
  render(limit: UsageLimit, runUrl: string | undefined): string[];
}

/** Explains that nothing was reviewed, when the limit resets, and how to rerun the review. */
export class MarkdownUsageLimitNotice implements UsageLimitNotice {
  private static readonly limitNames: Record<string, string> = {
    five_hour: "five-hour",
    seven_day: "weekly",
    seven_day_opus: "weekly Opus",
    seven_day_sonnet: "weekly Sonnet",
    seven_day_overage_included: "weekly",
    overage: "extra-usage",
  };

  readonly title = "Incomplete: Claude usage limit reached";

  describe(limit: UsageLimit): string {
    const reset = this.resetPhrase(limit);
    return `the reviewer hit the Claude ${this.limitName(limit)} limit${reset === undefined ? "" : `; it resets ${reset}`}`;
  }

  render(limit: UsageLimit, runUrl: string | undefined): string[] {
    const reset = this.resetPhrase(limit);
    return [
      `The Claude subscription behind this review hit its ${this.limitName(limit)} limit before the reviewer could finish, so this pass reviewed nothing. Open findings below still stand.`,
      "",
      `**Resets:** ${reset ?? "unknown. Claude Code did not report a reset time"}`,
      "",
      runUrl === undefined
        ? "**Rerun** the review workflow once the limit resets."
        : `[**Rerun the review**](${runUrl}) once the limit resets: open the run and choose **Re-run all jobs**.`,
    ];
  }

  private limitName(limit: UsageLimit): string {
    const name = limit.limitType === undefined ? undefined : MarkdownUsageLimitNotice.limitNames[limit.limitType];
    return name === undefined ? "usage" : `${name} usage`;
  }

  private resetPhrase(limit: UsageLimit): string | undefined {
    if (limit.resetsAt !== undefined) return `${limit.resetsAt.toISOString().slice(0, 16).replace("T", " ")} UTC`;
    return limit.resetText;
  }
}

export const usageLimitNotice: UsageLimitNotice = new MarkdownUsageLimitNotice();
