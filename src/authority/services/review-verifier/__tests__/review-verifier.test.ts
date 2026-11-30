import { describe, expect, it } from "vitest";
import type { ActionableFinding } from "@good-ground-collective/flight-rules/review";
import { FakeAuthorityClient } from "#src/authority/__tests__/fixtures/fake-authority-client.js";
import { ActionReviewVerifier } from "#src/authority/services/review-verifier/review-verifier.js";

describe("ActionReviewVerifier", () => {
  const finding: ActionableFinding = {
    id: "f-0123456789",
    path: "src/a.ts",
    line: 1,
    subject: "Pick a store",
    discussion: "Two stores fit.",
    label: "issue",
    type: "decide",
    blocking: true,
    severity: "major",
    details: "Needs an owner call.",
    resolved_when: "An owner picks one.",
    decision_owner: "storage",
    decision_options: [
      { id: "sql", description: "Use SQL." },
      { id: "kv", description: "Use a key-value store." },
    ],
  };
  const answer = { comment_id: 55, author_id: 6, option_id: "sql" };
  const comment = (login: string, id: number) => ({
    id: 55,
    user: { id, login, type: "User" },
    body: "sql",
    issue_url: "https://api.github.com/repos/o/r/issues/7",
  });

  const verifierFor = (logins: string[], commenter: { login: string; id: number }) => {
    const client = new FakeAuthorityClient({
      routes: { "/repos/o/r/issues/comments/55": comment(commenter.login, commenter.id) },
    });
    const policy = { owners: { "*": logins }, requireMapping: true };
    const verifier = new ActionReviewVerifier({ client, repo: "o/r", prNumber: 7, prAuthorId: 1, policy });
    return { client, verifier };
  };

  it("routes a decide finding through the wildcard mapping", async () => {
    const { verifier } = verifierFor(["Sam"], { login: "sam", id: 6 });
    await expect(verifier.authorize(answer, finding)).resolves.toBe(true);
  });

  it("rejects an answer from a login the wildcard does not map", async () => {
    const { verifier } = verifierFor(["wendy"], { login: "sam", id: 6 });
    await expect(verifier.authorize(answer, finding)).resolves.toBe(false);
  });

  it("verifies document evidence without reading GitHub", async () => {
    const { client, verifier } = verifierFor(["sam"], { login: "sam", id: 6 });
    await expect(verifier.verify({ kind: "document", url: "https://example.com/doc" }, "a".repeat(40))).resolves.toBe(true);
    expect(client.gets).toEqual([]);
  });
});
