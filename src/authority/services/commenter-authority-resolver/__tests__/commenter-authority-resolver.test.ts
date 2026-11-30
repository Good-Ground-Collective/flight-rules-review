import { describe, expect, it } from "vitest";
import { FakeAuthorityClient } from "#src/authority/__tests__/fixtures/fake-authority-client.js";
import { GitHubCommenterAuthorityResolver } from "#src/authority/services/commenter-authority-resolver/commenter-authority-resolver.js";
import type { AuthorityPolicy } from "#src/authority/models/policy/authority-policy.js";
import { GitHubError } from "#src/github/services/client/client-errors.js";

describe("GitHubCommenterAuthorityResolver", () => {
  const permissionPath = (login: string) => `/repos/o/r/collaborators/${login}/permission`;
  const open: AuthorityPolicy = { owners: { security: ["Sam"] }, requireMapping: false };

  const resolveOne = async (policy: AuthorityPolicy, user: { id: number; login: string; type: string }, client = new FakeAuthorityClient()) => {
    const resolver = new GitHubCommenterAuthorityResolver({ client, repo: "o/r", policy });
    const [entry] = await resolver.resolve(1, [user]);
    return entry;
  };

  it("never lets a bot decide and does not ask for its permission", async () => {
    const client = new FakeAuthorityClient();
    const entry = await resolveOne(open, { id: 5, login: "app[bot]", type: "Bot" }, client);
    expect(entry).toEqual({ login: "app[bot]", id: 5, human: false, decides: false, basis: "bot or app account" });
    expect(client.gets).toEqual([]);
  });

  it("lets a mapped owner decide regardless of case", async () => {
    const entry = await resolveOne(open, { id: 6, login: "sam", type: "User" });
    expect(entry).toEqual({
      login: "sam",
      id: 6,
      human: true,
      decides: true,
      basis: "explicit decision-owner mapping (only for the roles it maps)",
    });
  });

  it("refuses an unmapped human when a mapping is required", async () => {
    const entry = await resolveOne({ ...open, requireMapping: true }, { id: 7, login: "ann", type: "User" });
    expect(entry).toMatchObject({ human: true, decides: false, basis: "not in the required owner mapping" });
  });

  it("refuses the PR author without asking for permission", async () => {
    const client = new FakeAuthorityClient();
    const entry = await resolveOne(open, { id: 1, login: "octocat", type: "User" }, client);
    expect(entry).toMatchObject({ decides: false, basis: "PR author" });
    expect(client.gets).toEqual([]);
  });

  it("lets a writer decide through the permission API", async () => {
    const client = new FakeAuthorityClient({ routes: { [permissionPath("ann%20b")]: { permission: "maintain" } } });
    const entry = await resolveOne(open, { id: 8, login: "ann b", type: "User" }, client);
    expect(entry).toMatchObject({ decides: true, basis: "independent repository maintain access (fallback)" });
    expect(client.gets).toEqual([permissionPath("ann%20b")]);
  });

  it("refuses a read-only user", async () => {
    const client = new FakeAuthorityClient({ routes: { [permissionPath("ann")]: { permission: "read" } } });
    const entry = await resolveOne(open, { id: 9, login: "ann", type: "User" }, client);
    expect(entry).toMatchObject({ decides: false, basis: "repository read access" });
  });

  it("refuses a user whose permission lookup fails", async () => {
    const missing = new GitHubError({ status: 404, method: "GET", path: "x", detail: "missing" });
    const client = new FakeAuthorityClient({ routes: { [permissionPath("ann")]: missing } });
    const entry = await resolveOne(open, { id: 9, login: "ann", type: "User" }, client);
    expect(entry).toMatchObject({ decides: false, basis: "repository permission could not be read" });
  });

  it("resolves each commenter once", async () => {
    const resolver = new GitHubCommenterAuthorityResolver({ client: new FakeAuthorityClient(), repo: "o/r", policy: open });
    const sam = { id: 6, login: "Sam", type: "User" };
    const entries = await resolver.resolve(1, [sam, sam]);
    expect(entries).toHaveLength(1);
  });
});
