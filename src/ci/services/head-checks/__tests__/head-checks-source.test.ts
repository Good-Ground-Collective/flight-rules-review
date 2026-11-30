import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CheckRunBuilder } from "#src/ci/__tests__/fixtures/check-run-builder.js";
import { FakeChecksClient } from "#src/ci/services/head-checks/__tests__/fixtures/fake-checks-client.js";
import { GitHubHeadChecksSource } from "#src/ci/services/head-checks/head-checks-source.js";

describe("GitHubHeadChecksSource", () => {
  const builder = new CheckRunBuilder();

  it("loads every page, maps the payload to camelCase and drops this run's jobs", async () => {
    const client = new FakeChecksClient();
    client.pages = {
      "1": { total_count: 101, check_runs: Array.from({ length: 100 }, (_, index) => builder.wireRun({ id: index + 1 })) },
      "2": {
        total_count: 101,
        check_runs: [builder.wireRun({ id: 500, name: "review", details_url: "https://github.com/o/r/actions/runs/99/job/7" })],
      },
    };
    client.status = {
      state: "failure",
      total_count: 1,
      statuses: [{ context: "deploy", state: "failure", description: null, target_url: "https://ci/1" }],
    };

    const loaded = await new GitHubHeadChecksSource({ client, repo: "o/r", runId: "99" }).load("abc");

    expect(loaded.runs).toHaveLength(100);
    expect(loaded.runs[0]).toEqual(builder.run());
    expect(loaded.status).toEqual({
      state: "failure",
      totalCount: 1,
      statuses: [{ context: "deploy", state: "failure", description: null, targetUrl: "https://ci/1" }],
    });
    expect(client.gets).toEqual([
      "/repos/o/r/commits/abc/check-runs?per_page=100&page=1",
      "/repos/o/r/commits/abc/check-runs?per_page=100&page=2",
      "/repos/o/r/commits/abc/status?per_page=100",
    ]);
  });

  it("keeps every run when no workflow run id is given", async () => {
    const client = new FakeChecksClient();
    client.pages = { "1": { total_count: 1, check_runs: [builder.wireRun()] } };
    client.status = { state: "pending", total_count: 0, statuses: [] };

    const loaded = await new GitHubHeadChecksSource({ client, repo: "o/r" }).load("abc");

    expect(loaded.runs).toEqual([builder.run()]);
  });

  it("rejects a repository that is not owner/name", () => {
    expect(() => new GitHubHeadChecksSource({ client: new FakeChecksClient(), repo: "nope" })).toThrow(z.ZodError);
  });
});
