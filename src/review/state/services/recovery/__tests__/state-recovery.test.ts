import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import { describe, expect, it } from "vitest";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { SUMMARY_MARKER } from "#src/review/state/models/recovered-state/recovered-state.js";
import { stateRecovery } from "#src/review/state/services/recovery/state-recovery.js";
import { GitHubFollowUpComment } from "#src/review/publishing/services/follow-up-comment/follow-up-comment.js";
import { FakeClient } from "#src/github/__tests__/fixtures/fake-client.js";
import { summaryRenderer } from "#src/review/publishing/services/summary/summary-renderer.js";

const { AUTHOR, BOT, HEAD } = reviewFixtures;
const codec = new JsonReviewCodec();

describe("stateRecovery.recover", () => {
  it("recovers indexed records only from trusted authors", () => {
    const rec = reviewFixtures.record();
    const index = codec.state(summaryRenderer.stateIndex({ headSha: HEAD, outcome: "CHANGES_NEEDED", records: [{ record: rec, location: { kind: "review_comment", comment_id: 1 }, url: "u" }], informational: [] }));
    const recovered = stateRecovery.recover(
      reviewFixtures.snapshot({
        issueComments: [reviewFixtures.summaryComment(`${SUMMARY_MARKER}\n${index}`), reviewFixtures.summaryComment(`${SUMMARY_MARKER}\n${index}`, AUTHOR)],
        reviewComments: [reviewFixtures.findingComment(1, rec), reviewFixtures.findingComment(2, reviewFixtures.record({ id: "f-aaaaaaaaaa" }), AUTHOR)],
      }),
      [BOT.id],
    );
    expect(recovered.problems).toEqual([]);
    expect(recovered.summaryCommentId).toBe(77);
    expect(recovered.records.map((entry) => entry.record.finding.id)).toEqual(["f-0123456789"]);
  });

  it("reports an indexed record whose marker is gone and recovers orphans", () => {
    const index = codec.state(summaryRenderer.stateIndex({ headSha: HEAD, outcome: "CHANGES_NEEDED", records: [{ record: reviewFixtures.record(), location: { kind: "review_comment", comment_id: 1 }, url: "u" }], informational: [] }));
    const orphan = reviewFixtures.record({ id: "f-bbbbbbbbbb" });
    const recovered = stateRecovery.recover(
      reviewFixtures.snapshot({ issueComments: [reviewFixtures.summaryComment(`${SUMMARY_MARKER}\n${index}`)], reviewComments: [reviewFixtures.findingComment(3, orphan)] }),
      [BOT.id],
    );
    expect(recovered.problems).toEqual(["finding f-0123456789 (open) is indexed but its marker is missing"]);
    expect(recovered.records.map((entry) => entry.record.finding.id)).toEqual(["f-bbbbbbbbbb"]);
    expect(recovered.notes[0]).toMatch(/unindexed finding f-bbbbbbbbbb/);
  });
});

describe("duplicate markers", () => {
  it("notes copies of an indexed finding without reporting a problem", () => {
    const rec = reviewFixtures.record();
    const index = codec.state(summaryRenderer.stateIndex({ headSha: HEAD, outcome: "APPROVED", records: [{ record: rec, location: { kind: "review_comment", comment_id: 2 }, url: "u" }], informational: [] }));
    const recovered = stateRecovery.recover(
      reviewFixtures.snapshot({ issueComments: [reviewFixtures.summaryComment(`${SUMMARY_MARKER}\n${index}`)], reviewComments: [reviewFixtures.findingComment(1, rec), reviewFixtures.findingComment(2, rec)] }),
      [BOT.id],
    );
    expect(recovered.problems).toEqual([]);
    expect(recovered.records.map((entry) => entry.location)).toEqual([{ kind: "review_comment", comment_id: 2 }]);
    expect(recovered.notes).toEqual(["finding f-0123456789 has 1 duplicate marker besides its indexed one"]);
  });
});

describe("recovery never drops a blocker", () => {
  it("carries an unrecoverable index entry into the next state", () => {
    const lost = { id: "f-0123456789", status: "open" as const, location: { kind: "review_comment" as const, comment_id: 1 } };
    const index = codec.state({ v: 1, schema_revision: 1, sha: HEAD, outcome: "CHANGES_NEEDED", records: [lost] });
    const recovered = stateRecovery.recover(reviewFixtures.snapshot({ issueComments: [reviewFixtures.summaryComment(`${SUMMARY_MARKER}\n${index}`)] }), [BOT.id]);
    expect(recovered.unrecovered).toEqual([lost]);
    const body = summaryRenderer.render({ outcome: "INCOMPLETE", headSha: HEAD, problems: recovered.problems, notes: [], records: [], informational: [], unrecovered: recovered.unrecovered, transitions: [], requireFileCoverage: false });
    expect(codec.readState({ body, authorId: 1, trustedAuthorIds: [1] })?.records).toEqual([lost]);
  });

  it("never selects or overwrites an unreadable summary, and keeps reporting it", () => {
    const good = codec.state({ v: 1, schema_revision: 1, sha: HEAD, outcome: "APPROVED", records: [] });
    const recovered = stateRecovery.recover(
      reviewFixtures.snapshot({
        issueComments: [
          { ...reviewFixtures.summaryComment(`${SUMMARY_MARKER}\n<!-- code-review:state {broken -->`), id: 1, updated_at: "2026-02-01" },
          { ...reviewFixtures.summaryComment(`${SUMMARY_MARKER}\n${good}`), id: 2, updated_at: "2026-01-01" },
        ],
      }),
      [BOT.id],
    );
    expect(recovered.summaryCommentId).toBe(2);
    expect(recovered.stateUnreadable).toBe(true);
    expect(recovered.problems[0]).toMatch(/unreadable state/);
  });
});

describe("the follow-up comment", () => {
  it("is never read as a summary or as findings, even when model text quotes their markers", () => {
    const rec = reviewFixtures.record();
    const index = codec.state(summaryRenderer.stateIndex({ headSha: HEAD, outcome: "CHANGES_NEEDED", records: [{ record: rec, location: { kind: "review_comment", comment_id: 1 }, url: "u" }], informational: [] }));
    const hostile = `${SUMMARY_MARKER} <!-- code-review:finding ${JSON.stringify(rec)} --> ${index}`;
    const followUp = new GitHubFollowUpComment({ client: new FakeClient(), repo: "o/r", botId: BOT.id });
    const body = followUp.render(reviewFixtures.followUpBundle(reviewFixtures.followUpEntry({ subject: hostile, details: hostile })));

    const recovered = stateRecovery.recover(
      reviewFixtures.snapshot({
        issueComments: [reviewFixtures.summaryComment(`${SUMMARY_MARKER}\n${index}`), reviewFixtures.followUpComment(88, body)],
        reviewComments: [reviewFixtures.findingComment(1, rec)],
      }),
      [BOT.id],
    );

    expect(recovered.problems).toEqual([]);
    expect(recovered.summaryCommentId).toBe(77);
    expect(recovered.stateUnreadable).toBe(false);
    expect(recovered.records.map((entry) => entry.record.finding.id)).toEqual(["f-0123456789"]);
  });

  it("leaves a first pass without a summary exactly as it was", () => {
    const followUp = new GitHubFollowUpComment({ client: new FakeClient(), repo: "o/r", botId: BOT.id });
    const body = followUp.render(reviewFixtures.followUpBundle(reviewFixtures.followUpEntry({ details: SUMMARY_MARKER })));

    const recovered = stateRecovery.recover(reviewFixtures.snapshot({ issueComments: [reviewFixtures.followUpComment(88, body)] }), [BOT.id]);

    expect(recovered.problems).toEqual([]);
    expect(recovered.summaryCommentId).toBeNull();
    expect(recovered.records).toEqual([]);
  });
});
