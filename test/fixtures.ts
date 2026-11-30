import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import type { FindingRecord } from "@good-ground-collective/flight-rules/review";
import type { PullSnapshot } from "#src/pull-request/models/wire/pull-request-wire.js";

export const HEAD = "a".repeat(40);
export const BOT = { id: 900, login: "flight-rules-review[bot]", type: "Bot" };
export const AUTHOR = { id: 10, login: "author", type: "User" };

export function record(overrides: Partial<FindingRecord["finding"]> = {}, status: FindingRecord["status"] = "open"): FindingRecord {
  return {
    v: 1,
    schema_revision: 1,
    status,
    evidence: [],
    finding: {
      id: "f-0123456789",
      path: "src/a.ts",
      line: 3,
      label: "issue",
      type: "fix",
      blocking: true,
      severity: "major",
      subject: "Validate the input before use",
      discussion: "Unvalidated input reaches the query.",
      details: "Parse the input with the schema in src/a.ts:3 and add a test.",
      resolved_when: "The input is parsed and the test passes.",
      ...overrides,
    } as FindingRecord["finding"],
  };
}

export const PATCH = "@@ -1,2 +1,4 @@\n line1\n+line2\n+line3\n line4";

export function snapshot(partial: Partial<PullSnapshot> = {}): PullSnapshot {
  return {
    pull: {
      number: 7,
      title: "t",
      body: null,
      state: "open",
      draft: false,
      user: AUTHOR,
      head: { sha: HEAD, ref: "feature", repo: { full_name: "o/r" } },
      base: { sha: "b".repeat(40), ref: "main", repo: { full_name: "o/r", default_branch: "main" } },
      labels: [],
      html_url: "https://github.com/o/r/pull/7",
      additions: 2,
      deletions: 0,
      changed_files: 1,
    },
    files: [{ filename: "src/a.ts", status: "modified", additions: 2, deletions: 0, patch: PATCH }],
    issueComments: [],
    reviewComments: [],
    reviews: [],
    threads: [],
    ...partial,
  };
}

export function findingComment(id: number, rec: FindingRecord, user = BOT) {
  return {
    id,
    body: new JsonReviewCodec().render(rec),
    user,
    html_url: `https://github.com/o/r/pull/7#discussion_r${id}`,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    path: rec.finding.path,
    line: rec.finding.line,
    pull_request_review_id: 1,
  };
}
