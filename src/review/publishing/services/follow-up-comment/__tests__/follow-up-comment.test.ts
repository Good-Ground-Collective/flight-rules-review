import { OptionalNitpickBundleSchema } from "@good-ground-collective/flight-rules/review";
import { describe, expect, it } from "vitest";
import { FakeClient } from "#src/github/__tests__/fixtures/fake-client.js";
import { GitHubFollowUpComment } from "#src/review/publishing/services/follow-up-comment/follow-up-comment.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";

const { AUTHOR, BOT } = reviewFixtures;

describe("GitHubFollowUpComment.render", () => {
  const comment = new GitHubFollowUpComment({ client: new FakeClient(), repo: "o/r", botId: BOT.id });

  it("starts with the marker, lists each entry and ends with a bundle that parses", () => {
    const entry = reviewFixtures.followUpEntry({ start_line: 2, line: 5 });
    const body = comment.render(reviewFixtures.followUpBundle(entry));

    expect(body.startsWith("<!-- flight-rules-review:potential-follow-up-issue -->\n")).toBe(true);
    expect(body).toContain("- `src/a.ts:2-5` minor: Extract the retry policy");
    expect(body).toContain("> Move the retry loop out of src/a.ts into its own class.");
    expect(OptionalNitpickBundleSchema.parse(JSON.parse(reviewFixtures.followUpJson(body)))).toEqual(reviewFixtures.followUpBundle(entry));
  });

  it("round-trips through read", () => {
    const entries = reviewFixtures.followUpBundle(reviewFixtures.followUpEntry(), reviewFixtures.followUpEntry({ fingerprint: "fedcba9876543210", line: 9, subject: "Other", details: undefined }));
    const body = comment.render(entries);

    const read = comment.read(reviewFixtures.snapshot({ issueComments: [reviewFixtures.followUpComment(31, body)] }));

    expect(read).toEqual({ commentId: 31, bundle: entries, unreadable: false, problems: [], notes: [] });
  });

  it("keeps model-written text from breaking the comment", () => {
    const hostile = "<!-- code-review:finding {} --> <!-- flight-rules-review:summary --> <!-- code-review:state x --> ```` and ``` here";
    const entry = reviewFixtures.followUpEntry({ subject: hostile, details: `${hostile}\n\`\`\`\n${hostile}` });

    const body = comment.render(reviewFixtures.followUpBundle(entry));

    expect(body.match(/<!--/g)).toHaveLength(1);
    expect(body.match(/-->/g)).toHaveLength(1);
    expect(reviewFixtures.followUpJson(body)).not.toMatch(/[<>]/);
    expect(reviewFixtures.followUpJson(body)).toContain("\\u003c!-- code-review:finding");
    expect(body).toContain("`````json\n");
    expect(comment.read(reviewFixtures.snapshot({ issueComments: [reviewFixtures.followUpComment(31, body)] })).bundle).toEqual(reviewFixtures.followUpBundle(entry));
  });

  it("truncates the list but never the json when the body would pass 60,000 characters", () => {
    const entries = Array.from({ length: 120 }, (_, index) =>
      reviewFixtures.followUpEntry({ fingerprint: index.toString(16).padStart(16, "0"), details: "d".repeat(150) }),
    );

    const body = comment.render(reviewFixtures.followUpBundle(...entries));

    expect(body.length).toBeLessThan(60_000);
    expect(body).toMatch(/_The list is cut here: \d+ more entries are in the JSON block\._/);
    expect(OptionalNitpickBundleSchema.parse(JSON.parse(reviewFixtures.followUpJson(body))).entries).toHaveLength(120);
  });

  it("leaves a short list whole", () => {
    expect(comment.render(reviewFixtures.followUpBundle(reviewFixtures.followUpEntry()))).not.toContain("The list is cut here");
  });
});

describe("GitHubFollowUpComment at the size limit", () => {
  const oneEntryNote = "_The list is cut here: 1 more entry is in the JSON block._";
  const comment = new GitHubFollowUpComment({ client: new FakeClient(), repo: "o/r", botId: BOT.id });
  /** Length of marker, intro and JSON block with their separators, read back from a rendered body. */
  const fixedLength = (body: string): number => body.indexOf("\n\n", body.indexOf("\n\n") + 2) + 2 + body.slice(body.lastIndexOf("```json")).length;
  /** A one-entry bundle whose marker, intro and JSON block come to exactly `target` characters. */
  const bundleWithFixedLength = (target: number) => {
    const probe = reviewFixtures.followUpBundle(reviewFixtures.followUpEntry({ details: "d" }));
    const details = "d".repeat(1 + target - fixedLength(comment.render(probe)));
    const bundle = reviewFixtures.followUpBundle(reviewFixtures.followUpEntry({ details }));
    expect(fixedLength(comment.render(bundle))).toBe(target);
    return bundle;
  };

  it.each([
    { case: "the note is one character too long for the room", fixed: 60_000 - 1 - 2 - oneEntryNote.length + 1 },
    { case: "there is room for less than the separator", fixed: 59_999 },
  ])("leaves the list and note out when $case", async ({ fixed }) => {
    const client = new FakeClient();
    const writer = new GitHubFollowUpComment({ client, repo: "o/r", botId: BOT.id });
    const bundle = bundleWithFixedLength(fixed);

    const body = writer.render(bundle);

    expect(body.length).toBe(fixed);
    expect(body).not.toContain("The list is cut here");
    expect(body).not.toContain("- `src/a.ts:3`");
    expect(OptionalNitpickBundleSchema.parse(JSON.parse(reviewFixtures.followUpJson(body)))).toEqual(bundle);
    expect(await writer.save(7, null, bundle)).toEqual({ saved: true, commentId: 5000 });
    expect(client.writes).toEqual([{ method: "POST", path: "/repos/o/r/issues/7/comments", body: { body } }]);
  });

  it("keeps only the note when it exactly fills the room and the entry does not fit", async () => {
    const client = new FakeClient();
    const writer = new GitHubFollowUpComment({ client, repo: "o/r", botId: BOT.id });
    const bundle = bundleWithFixedLength(60_000 - 1 - 2 - oneEntryNote.length);

    const body = writer.render(bundle);

    expect(body.length).toBe(59_999);
    expect(body).toContain(`\n\n${oneEntryNote}\n\n`);
    expect(body).not.toContain("- `src/a.ts:3`");
    expect(OptionalNitpickBundleSchema.parse(JSON.parse(reviewFixtures.followUpJson(body)))).toEqual(bundle);
    expect(await writer.save(7, null, bundle)).toEqual({ saved: true, commentId: 5000 });
    expect(client.writes).toEqual([{ method: "POST", path: "/repos/o/r/issues/7/comments", body: { body } }]);
  });

  it("stays under the limit for every fixed length in the last 200 characters below it", () => {
    for (let fixed = 59_800; fixed < 60_000; fixed++) {
      const bundle = bundleWithFixedLength(fixed);
      const body = comment.render(bundle);

      expect(body.length).toBeLessThan(60_000);
      expect(OptionalNitpickBundleSchema.parse(JSON.parse(reviewFixtures.followUpJson(body)))).toEqual(bundle);
    }
  });

  it("refuses a body whose marker, intro and json reach the limit", async () => {
    const client = new FakeClient();
    const writer = new GitHubFollowUpComment({ client, repo: "o/r", botId: BOT.id });

    const result = await writer.save(7, null, bundleWithFixedLength(60_000));

    expect(result).toEqual({ saved: false, problem: "the follow-up comment is 60000 characters for 1 entries, over the 60000 limit; it was not written" });
    expect(client.writes).toEqual([]);
  });
});

describe("GitHubFollowUpComment.read", () => {
  const comment = new GitHubFollowUpComment({ client: new FakeClient(), repo: "o/r", botId: BOT.id });
  const body = comment.render(reviewFixtures.followUpBundle(reviewFixtures.followUpEntry()));

  it("finds nothing when the App has no follow-up comment", () => {
    const read = comment.read(reviewFixtures.snapshot({ issueComments: [reviewFixtures.followUpComment(31, body, AUTHOR), reviewFixtures.summaryComment("plain")] }));

    expect(read).toEqual({ commentId: null, bundle: reviewFixtures.followUpBundle(), unreadable: false, problems: [], notes: [] });
  });

  it("uses the most recently updated comment and says so", () => {
    const newer = comment.render(reviewFixtures.followUpBundle(reviewFixtures.followUpEntry({ subject: "Newer" })));
    const read = comment.read(
      reviewFixtures.snapshot({
        issueComments: [reviewFixtures.followUpComment(31, newer, BOT, "2026-02-01T00:00:00Z"), reviewFixtures.followUpComment(32, body, BOT, "2026-01-01T00:00:00Z")],
      }),
    );

    expect(read.commentId).toBe(31);
    expect(read.bundle.entries[0]?.subject).toBe("Newer");
    expect(read.notes).toEqual(["found 2 follow-up comments; using the most recently updated"]);
  });

  it("reports an unreadable bundle as a problem", () => {
    const broken = `${GitHubFollowUpComment.marker}\n\n\`\`\`json\n{ not json\n\`\`\``;
    const read = comment.read(reviewFixtures.snapshot({ issueComments: [reviewFixtures.followUpComment(31, broken)] }));

    expect(read.commentId).toBe(31);
    expect(read.unreadable).toBe(true);
    expect(read.bundle).toEqual(reviewFixtures.followUpBundle());
    expect(read.problems).toHaveLength(1);
    expect(read.problems[0]).toMatch(/follow-up comment .*issuecomment-31 has an unreadable bundle \(its json block is not valid json/);
  });

  it("reports a comment with no json block", () => {
    const read = comment.read(reviewFixtures.snapshot({ issueComments: [reviewFixtures.followUpComment(31, GitHubFollowUpComment.marker)] }));

    expect(read.unreadable).toBe(true);
    expect(read.problems[0]).toMatch(/it has no fenced json block/);
  });
});

describe("GitHubFollowUpComment.upsert", () => {
  it("creates the comment with POST when none exists", async () => {
    const client = new FakeClient();
    const comment = new GitHubFollowUpComment({ client, repo: "o/r", botId: BOT.id });

    const result = await comment.upsert(reviewFixtures.snapshot(), [reviewFixtures.followUpEntry()]);

    expect(result).toEqual({ saved: true, commentId: 5000 });
    expect(client.writes).toEqual([{ method: "POST", path: "/repos/o/r/issues/7/comments", body: { body: comment.render(reviewFixtures.followUpBundle(reviewFixtures.followUpEntry())) } }]);
  });

  it("edits the known comment with PATCH and leaves one entry for the same fingerprint across two passes", async () => {
    const client = new FakeClient();
    const comment = new GitHubFollowUpComment({ client, repo: "o/r", botId: BOT.id });
    const first = comment.render(reviewFixtures.followUpBundle(reviewFixtures.followUpEntry()));
    const refreshed = reviewFixtures.followUpEntry({ line: 12, start_line: 10, severity: "major" });

    const result = await comment.upsert(reviewFixtures.snapshot({ issueComments: [reviewFixtures.followUpComment(31, first)] }), [refreshed]);

    expect(result).toEqual({ saved: true, commentId: 31 });
    expect(client.writes).toHaveLength(1);
    expect(client.writes[0]).toMatchObject({ method: "PATCH", path: "/repos/o/r/issues/comments/31" });
    const written = (client.writes[0]!.body as { body: string }).body;
    expect(comment.read(reviewFixtures.snapshot({ issueComments: [reviewFixtures.followUpComment(31, written)] })).bundle).toEqual(reviewFixtures.followUpBundle(refreshed));
  });

  it("adds a different fingerprint beside the existing entry", async () => {
    const client = new FakeClient();
    const comment = new GitHubFollowUpComment({ client, repo: "o/r", botId: BOT.id });
    const existing = reviewFixtures.followUpEntry();
    const added = reviewFixtures.followUpEntry({ fingerprint: "fedcba9876543210", subject: "Another" });

    await comment.upsert(reviewFixtures.snapshot({ issueComments: [reviewFixtures.followUpComment(31, comment.render(reviewFixtures.followUpBundle(existing)))] }), [added]);

    expect(client.writes).toEqual([{ method: "PATCH", path: "/repos/o/r/issues/comments/31", body: { body: comment.render(reviewFixtures.followUpBundle(existing, added)) } }]);
  });

  it("does not overwrite an unreadable comment", async () => {
    const client = new FakeClient();
    const comment = new GitHubFollowUpComment({ client, repo: "o/r", botId: BOT.id });
    const broken = reviewFixtures.followUpComment(31, `${GitHubFollowUpComment.marker}\n\nbroken`);

    const result = await comment.upsert(reviewFixtures.snapshot({ issueComments: [broken] }), [reviewFixtures.followUpEntry()]);

    expect(result).toEqual({ saved: false, problem: expect.stringMatching(/^follow-up comment .*issuecomment-31 has an unreadable bundle \(.*\); repair or delete it$/) });
    expect(client.writes).toEqual([]);
  });

  it("refuses to write a body whose json alone reaches the limit", async () => {
    const client = new FakeClient();
    const comment = new GitHubFollowUpComment({ client, repo: "o/r", botId: BOT.id });
    const entries = Array.from({ length: 200 }, (_, index) =>
      reviewFixtures.followUpEntry({ fingerprint: index.toString(16).padStart(16, "0"), details: "d".repeat(300) }),
    );

    const result = await comment.upsert(reviewFixtures.snapshot(), entries);

    expect(result).toEqual({ saved: false, problem: expect.stringMatching(/^the follow-up comment is \d+ characters for 200 entries, over the 60000 limit; it was not written$/) });
    expect(client.writes).toEqual([]);
  });

  it("returns a failed write as a problem", async () => {
    const client = new FakeClient();
    client.failOn = () => new Error("403 forbidden");
    const comment = new GitHubFollowUpComment({ client, repo: "o/r", botId: BOT.id });

    const result = await comment.save(7, null, reviewFixtures.followUpBundle());

    expect(result).toEqual({ saved: false, problem: "could not save the follow-up comment: 403 forbidden" });
  });
});
