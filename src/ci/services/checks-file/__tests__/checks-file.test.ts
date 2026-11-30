import { describe, expect, it } from "vitest";
import { CheckRunBuilder } from "#src/ci/__tests__/fixtures/check-run-builder.js";
import { checksFile } from "#src/ci/services/checks-file/checks-file.js";

describe("ReviewerChecksFile", () => {
  const builder = new CheckRunBuilder();

  it("writes checks.json with citable snake_case ids, outcomes and the pending count", () => {
    const { run, headChecks } = builder;
    const file = checksFile.build(headChecks([run(), run({ id: 2, name: "test", status: "queued", conclusion: null, htmlUrl: null })]), "abc", "now");

    expect(file).toMatchObject({
      head_sha: "abc",
      fetched_at: "now",
      available: true,
      pending: 1,
      check_runs: [
        { check_run_id: 1, name: "ci", app: "github-actions", status: "completed", conclusion: "success", url: "https://github.com/o/r/runs/1", completed_at: "2026-01-01T00:00:00Z" },
        { check_run_id: 2, name: "test", status: "queued", conclusion: null, url: "https://github.com/o/r/actions/runs/11/job/1" },
      ],
      commit_status: { state: "none", statuses: [] },
    });
  });

  it("marks CI unavailable instead of failing when it could not be read", () => {
    const file = checksFile.build(new Error("403 Resource not accessible by integration"), "abc", "now");

    expect(file).toMatchObject({ available: false, check_runs: [], commit_status: { state: "unknown" } });
    expect(file.note).toMatch(/could not be fetched \(403 Resource not accessible by integration\)/);
  });

  it("states a deliberate omission as not collected rather than a failed fetch", () => {
    const file = checksFile.notCollected("this review covers a recorded head", "abc", "now");

    expect(file).toMatchObject({ head_sha: "abc", fetched_at: "now", available: false, check_runs: [], commit_status: { state: "unknown" } });
    expect(file.note).toBe("CI results were not collected: this review covers a recorded head. Treat every CI outcome as unverified.");
  });
});
