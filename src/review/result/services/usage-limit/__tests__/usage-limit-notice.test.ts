import { describe, expect, it } from "vitest";
import { usageLimitNotice } from "#src/review/result/services/usage-limit/usage-limit-notice.js";

describe("MarkdownUsageLimitNotice", () => {
  const resetsAt = new Date("2026-11-30T07:00:00Z");
  const runUrl = "https://github.com/o/r/actions/runs/11";

  it("names the limit, the UTC reset and links the run for a rerun", () => {
    const lines = usageLimitNotice.render({ resetsAt, limitType: "five_hour" }, runUrl);
    expect(lines[0]).toContain("hit its five-hour usage limit");
    expect(lines).toContain("**Resets:** 2026-11-30 07:00 UTC");
    expect(lines.at(-1)).toBe(`[**Rerun the review**](${runUrl}) once the limit resets: open the run and choose **Re-run all jobs**.`);
  });

  it("uses the CLI wording, or says the reset is unknown", () => {
    expect(usageLimitNotice.render({ resetText: "7am (UTC)" }, runUrl)).toContain("**Resets:** 7am (UTC)");
    expect(usageLimitNotice.render({}, undefined)).toEqual(expect.arrayContaining([
      "**Resets:** unknown. Claude Code did not report a reset time",
      "**Rerun** the review workflow once the limit resets.",
    ]));
  });

  it("describes the limit in one line for logs", () => {
    expect(usageLimitNotice.describe({ resetsAt, limitType: "seven_day" })).toBe(
      "the reviewer hit the Claude weekly usage limit; it resets 2026-11-30 07:00 UTC",
    );
    expect(usageLimitNotice.describe({ limitType: "unlisted" })).toBe("the reviewer hit the Claude usage limit");
  });
});
