import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import { describe, expect, it } from "vitest";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { SUMMARY_MARKER } from "#src/review/state/models/recovered-state/recovered-state.js";
import { summaryRenderer, SUMMARY_BUDGET } from "#src/review/publishing/services/summary/summary-renderer.js";

const { HEAD } = reviewFixtures;
const codec = new JsonReviewCodec();

describe("renderSummary", () => {
  it("leads with the outcome and ends with a parseable state marker", () => {
    const rec = reviewFixtures.record();
    const body = summaryRenderer.render({
      outcome: "CHANGES_NEEDED",
      headSha: HEAD,
      outcomeReason: "One blocking fix.",
      problems: [],
      notes: [],
      records: [{ record: rec, location: { kind: "review_comment", comment_id: 1 }, url: "https://x" }],
      informational: [],
      transitions: [],
    });
    expect(body.startsWith(SUMMARY_MARKER)).toBe(true);
    expect(body).toContain("> [!CAUTION]");
    expect(body).toContain("### Required fixes");
    const state = codec.readState({ body, authorId: 1, trustedAuthorIds: [1] });
    expect(state?.records).toEqual([{ id: rec.finding.id, status: "open", location: { kind: "review_comment", comment_id: 1 } }]);
  });

  it("names every problem when incomplete and stays under budget", () => {
    const records = Array.from({ length: 400 }, (_, index) => ({
      record: reviewFixtures.record({ id: `f-${index.toString(16).padStart(10, "0")}`, subject: "x".repeat(300), blocking: false, severity: "minor", label: "suggestion" }),
      location: { kind: "review_comment" as const, comment_id: index + 1 },
      url: "https://x",
    }));
    const body = summaryRenderer.render({ outcome: "INCOMPLETE", headSha: HEAD, problems: ["state write failed"], notes: [], records, informational: [], transitions: [] });
    expect(body).toContain("state write failed");
    expect(body.length).toBeLessThanOrEqual(SUMMARY_BUDGET);
  });

  it("explains a usage limit with its reset time and a rerun link, keeping the state marker", () => {
    const body = summaryRenderer.render({
      outcome: "INCOMPLETE",
      headSha: HEAD,
      problems: [],
      notes: [],
      records: [],
      informational: [],
      transitions: [],
      runUrl: "https://github.com/o/r/actions/runs/11",
      usageLimit: { resetsAt: new Date("2026-11-30T07:00:00Z"), limitType: "five_hour" },
    });

    expect(body).toContain("> **Incomplete: Claude usage limit reached.**");
    expect(body).toContain("> **Resets:** 2026-11-30 07:00 UTC");
    expect(body).toContain("> [**Rerun the review**](https://github.com/o/r/actions/runs/11) once the limit resets");
    expect(body).not.toContain("after fixing the cause");
    expect(codec.readState({ body, authorId: 1, trustedAuthorIds: [1] })?.outcome).toBe("INCOMPLETE");
  });
});
