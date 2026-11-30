import { beforeEach, describe, expect, it } from "vitest";
import { GitHubFinalGateReview } from "#src/action-steps/services/gate-review/final-gate-review.js";
import { FakePullSource } from "#src/action-steps/services/gate-review/__tests__/fixtures/fake-pull-source.js";
import { CheckRunBuilder } from "#src/ci/__tests__/fixtures/check-run-builder.js";
import type { HeadChecks, HeadChecksSource } from "#src/ci/services/head-checks/head-checks-source.js";
import { FakeClient } from "#src/github/__tests__/fixtures/fake-client.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { GitHubReviewPublisher } from "#src/review/publishing/services/publisher/review-publisher.js";

describe("GitHubFinalGateReview", () => {
  const checks = new CheckRunBuilder();
  const staleRequest = { id: 61, body: "", user: reviewFixtures.BOT, state: "CHANGES_REQUESTED", html_url: "u61", commit_id: "old" };
  let client: FakeClient;
  let log: string[];

  const gate = (props: { approve: boolean; head?: string; loaded?: HeadChecks }): GitHubFinalGateReview => {
    const loaded = props.loaded ?? checks.headChecks([checks.run()]);
    const source: HeadChecksSource = { load: async () => loaded };
    const pulls = new FakePullSource();
    pulls.current = { ...pulls.current, head: { sha: props.head ?? reviewFixtures.HEAD, ref: "feature", repo: null } };
    return new GitHubFinalGateReview({
      client,
      repo: "o/r",
      prNumber: 7,
      headSha: reviewFixtures.HEAD,
      botId: reviewFixtures.BOT.id,
      approve: props.approve,
      pulls,
      checks: source,
      publisher: new GitHubReviewPublisher({ client, repo: "o/r", log: (line) => log.push(line) }),
      log: (line) => log.push(line),
    });
  };

  beforeEach(() => {
    client = new FakeClient();
    log = [];
  });

  it("writes nothing when the head moved before the gate review", async () => {
    const problems = await gate({ approve: true, head: "d".repeat(40) }).submit([staleRequest]);

    expect(problems).toEqual(["the PR head moved before the final gate review"]);
    expect(client.writes).toEqual([]);
  });

  it("approves the reviewed head when approval is on and CI is green", async () => {
    const problems = await gate({ approve: true }).submit([staleRequest]);

    expect(problems).toEqual([]);
    expect(client.writes).toEqual([
      {
        method: "POST",
        path: "/repos/o/r/pulls/7/reviews",
        body: { commit_id: reviewFixtures.HEAD, event: "APPROVE", body: `**flight-rules review** of \`${reviewFixtures.HEAD.slice(0, 7)}\`: nothing blocking is open.` },
      },
    ]);
  });

  it("withholds approval while CI is red and dismisses the change request instead", async () => {
    const loaded = checks.headChecks([checks.run({ conclusion: "failure" })]);

    const problems = await gate({ approve: true, loaded }).submit([staleRequest]);

    expect(problems).toEqual([]);
    expect(log).toEqual(["::notice::approval withheld until CI is green (ci did not pass); dismissing the change request instead"]);
    expect(client.writes).toEqual([
      {
        method: "PUT",
        path: "/repos/o/r/pulls/7/reviews/61/dismissals",
        body: { message: `Resolved at ${reviewFixtures.HEAD.slice(0, 7)}: nothing blocking is open.`, event: "DISMISS" },
      },
    ]);
  });

  it("only dismisses when approval is off", async () => {
    await gate({ approve: false }).submit([staleRequest]);

    expect(client.writes.map((write) => write.method)).toEqual(["PUT"]);
    expect(log).toEqual([]);
  });

  it("reports a failed write as a problem instead of throwing", async () => {
    client.failOn = () => new Error("boom");

    const problems = await gate({ approve: true }).submit([]);

    expect(problems).toEqual(["could not submit the final gate review: boom"]);
  });
});
