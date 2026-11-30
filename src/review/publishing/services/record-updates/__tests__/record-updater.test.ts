import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import type { FindingRecord } from "@good-ground-collective/flight-rules/review";
import { describe, expect, it } from "vitest";
import { FakeClient } from "#src/github/__tests__/fixtures/fake-client.js";
import { GitHubError } from "#src/github/services/client/client-errors.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import type { RecordUpdateInput } from "#src/review/publishing/models/record-update/record-update.js";
import { GitHubRecordUpdater } from "#src/review/publishing/services/record-updates/record-updater.js";

const { BOT, HEAD } = reviewFixtures;
const codec = new JsonReviewCodec();

describe("GitHubRecordUpdater", () => {
  const evidence = [{ kind: "commit" as const, sha: HEAD }];
  type PriorEntries = RecordUpdateInput["priorEntries"];
  const emptyState = () => reviewFixtures.publishState();

  describe("GitHubRecordUpdater review-body records", () => {
    const separator = "\n\n---\n\n";
    const header = "**flight-rules review** header";
    const input = (prior: FindingRecord, next: FindingRecord, priorEntries: PriorEntries) => ({
      snapshot: reviewFixtures.snapshot({
        reviews: [{ id: 5, state: "COMMENTED", user: BOT, body: [header, codec.render(prior)].join(separator), html_url: "https://r", commit_id: HEAD }],
      }),
      headSha: HEAD,
      recovered: [{ record: prior, location: { kind: "review_body" as const, review_id: 5 }, url: "https://r" }],
      planned: [next],
      priorEntries,
    });
    const prior = reviewFixtures.record({ path: "", line: 0 });
    const resolved: FindingRecord = { ...prior, status: "resolved", evidence };

    it("rewrites the review body behind its header and notes the transition", async () => {
      const client = new FakeClient();
      const state = emptyState();
      await new GitHubRecordUpdater({ client, repo: "o/r" }).apply(input(prior, resolved, [{ id: prior.finding.id, status: "resolved", reason: "Fixed.", evidence }]), state);

      expect(client.writes[0]).toEqual({ method: "PUT", path: "/repos/o/r/pulls/7/reviews/5", body: { body: [header, codec.render(resolved)].join(separator) } });
      expect(client.writes[1]?.method).toBe("POST");
      expect(client.writes[1]?.path).toBe("/repos/o/r/issues/7/comments");
      expect((client.writes[1]?.body as { body: string }).body).toMatch(/^\*\*f-0123456789\*\* \(Validate the input before use\)\n\n\*\*Resolved\*\* at `aaaaaaa`: Fixed\.$/);
      expect(state.published).toEqual([{ record: resolved, location: { kind: "review_body", review_id: 5 }, url: "https://r" }]);
      expect(state.transitions).toEqual([{ id: prior.finding.id, from: "open", to: "resolved", updated: false, reason: "Fixed." }]);
      expect(state.problems).toEqual([]);
    });

    it("keeps the confirmed record and replies to nothing when the body rewrite fails", async () => {
      const client = new FakeClient();
      client.failOn = (method, path) => (method === "PUT" ? new GitHubError({ status: 500, method, path, detail: "boom" }) : undefined);
      const state = emptyState();
      await new GitHubRecordUpdater({ client, repo: "o/r" }).apply(input(prior, resolved, [{ id: prior.finding.id, status: "resolved", reason: "Fixed.", evidence }]), state);

      expect(client.writes).toEqual([]);
      expect(state.problems).toEqual(["could not update the findings in review 5: GitHub PUT /repos/o/r/pulls/7/reviews/5 failed with 500: boom"]);
      expect(state.published).toEqual([{ record: prior, location: { kind: "review_body", review_id: 5 }, url: "https://r" }]);
      expect(state.transitions).toEqual([]);
    });

    it("only replies, without rewriting the body, when the record is unchanged and a still-open reply is due", async () => {
      const client = new FakeClient();
      const state = emptyState();
      await new GitHubRecordUpdater({ client, repo: "o/r" }).apply(input(prior, prior, [{ id: prior.finding.id, status: "still_open", reason: "Still there.", reply: "Still reproduces." }]), state);

      expect(client.writes.map((write) => `${write.method} ${write.path}`)).toEqual(["POST /repos/o/r/issues/7/comments"]);
      expect((client.writes[0]?.body as { body: string }).body).toMatch(/Still reproduces\.$/);
      expect(state.transitions).toEqual([]);
    });
  });

  describe("GitHubRecordUpdater replies", () => {
    const prior = reviewFixtures.record();
    const located = [{ record: prior, location: { kind: "review_comment" as const, comment_id: 1 }, url: "u" }];
    const run = (client: FakeClient, planned: FindingRecord, priorEntries: PriorEntries) => {
      const state = emptyState();
      return new GitHubRecordUpdater({ client, repo: "o/r" })
        .apply({ snapshot: reviewFixtures.snapshot(), headSha: HEAD, recovered: located, planned: [planned], priorEntries }, state)
        .then(() => state);
    };

    it("names the withdrawal basis in the reply to a withdrawn finding", async () => {
      const client = new FakeClient();
      const withdrawn: FindingRecord = { ...prior, status: "withdrawn", evidence };
      const state = await run(client, withdrawn, [{ id: prior.finding.id, status: "withdrawn", reason: "Not real.", evidence, withdrawal_basis: "no_longer_applicable" }]);

      expect((client.writes[1]?.body as { body: string }).body).toBe("**Withdrawn** (no longer applicable): Not real.");
      expect(client.writes[1]?.path).toBe("/repos/o/r/pulls/7/comments/1/replies");
      expect(state.transitions).toEqual([{ id: prior.finding.id, from: "open", to: "withdrawn", updated: false, reason: "Not real." }]);
    });

    it("quotes the previous version in the reply when the finding text changed", async () => {
      const client = new FakeClient();
      const updated = reviewFixtures.record({ subject: "Validate the input at the boundary" });
      const state = await run(client, updated, [{ id: prior.finding.id, status: "still_open", reason: "Reworded." }]);

      const reply = (client.writes[1]?.body as { body: string }).body;
      expect(reply).toMatch(/^\*\*Updated\*\* at `aaaaaaa`: Reworded\.\n\n<details>/);
      expect(reply).toContain("<!-- flight-rules-review:previous ");
      expect(reply).toContain("Validate the input before use");
      expect(state.transitions).toEqual([{ id: prior.finding.id, from: "open", to: "open", updated: true, reason: "Reworded." }]);
    });

    it("records a problem, but still indexes the update, when the reply cannot be posted", async () => {
      const client = new FakeClient();
      client.failOn = (method, path) => (path.endsWith("/replies") ? new GitHubError({ status: 403, method, path, detail: "forbidden" }) : undefined);
      const resolved: FindingRecord = { ...prior, status: "resolved", evidence };
      const state = await run(client, resolved, [{ id: prior.finding.id, status: "resolved", reason: "Fixed.", evidence }]);

      expect(state.problems).toEqual(["could not post the reply for f-0123456789: GitHub POST /repos/o/r/pulls/7/comments/1/replies failed with 403: forbidden"]);
      expect(state.published.map((entry) => entry.record.status)).toEqual(["resolved"]);
    });

    it("skips planned records that were never published", async () => {
      const client = new FakeClient();
      const state = emptyState();
      await new GitHubRecordUpdater({ client, repo: "o/r" }).apply({ snapshot: reviewFixtures.snapshot(), headSha: HEAD, recovered: [], planned: [prior], priorEntries: [] }, state);

      expect(client.writes).toEqual([]);
      expect(state.published).toEqual([]);
    });
  });
});
