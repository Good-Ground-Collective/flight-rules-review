import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import type { FindingRecord, OptionalNitpickBundle, OptionalNitpickEntry, NewFinding, Review, ReviewOutcome } from "@good-ground-collective/flight-rules/review";
import { FAKE_BOT } from "#src/github/__tests__/fixtures/fake-client.js";
import type { PullSnapshot } from "#src/pull-request/models/snapshot/pull-snapshot.js";
import type { PublishState } from "#src/review/publishing/models/publish-state/publish-state.js";

/** Builds the pull request snapshots, finding records and comments that review tests read from. */
export class ReviewFixtures {
  readonly HEAD = "a".repeat(40);
  readonly BOT = FAKE_BOT;
  readonly AUTHOR = { id: 10, login: "author", type: "User" };
  readonly PATCH = "@@ -1,2 +1,4 @@\n line1\n+line2\n+line3\n line4";

  record(overrides: Partial<FindingRecord["finding"]> = {}, status: FindingRecord["status"] = "open"): FindingRecord {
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

  snapshot(partial: Partial<PullSnapshot> = {}): PullSnapshot {
    return {
      pull: {
        number: 7,
        title: "t",
        body: null,
        state: "open",
        draft: false,
        user: this.AUTHOR,
        head: { sha: this.HEAD, ref: "feature", repo: { full_name: "o/r" } },
        base: { sha: "b".repeat(40), ref: "main", repo: { full_name: "o/r", default_branch: "main" } },
        labels: [],
        html_url: "https://github.com/o/r/pull/7",
        additions: 2,
        deletions: 0,
        changed_files: 1,
      },
      files: [{ filename: "src/a.ts", status: "modified", additions: 2, deletions: 0, patch: this.PATCH }],
      issueComments: [],
      reviewComments: [],
      reviews: [],
      threads: [],
      ...partial,
    };
  }

  publishState(): PublishState {
    return { published: [], transitions: [], problems: [], knownReviews: new Set(), knownComments: new Set() };
  }

  findingComment(id: number, rec: FindingRecord, user = this.BOT) {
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

  newFinding(overrides: { blocking?: boolean; severity?: "critical" | "major" | "minor" | "trivial"; path?: string; line?: number; start_line?: number; subject?: string } = {}): NewFinding {
    return {
      label: "issue",
      type: "fix",
      blocking: true,
      severity: "major",
      path: "src/a.ts",
      line: 3,
      subject: "Validate the input before use",
      discussion: "Unvalidated input reaches the query.",
      details: "Parse the input with the schema in src/a.ts:3 and add a test.",
      resolved_when: "The input is parsed and the test passes.",
      ...overrides,
    };
  }

  decisionFinding(overrides: { line?: number; subject?: string } = {}): NewFinding {
    return {
      type: "decide",
      decision_owner: "owner",
      decision_options: [
        { id: "a", description: "Keep it" },
        { id: "b", description: "Change it" },
      ],
      label: "issue",
      blocking: true,
      severity: "major",
      path: "src/a.ts",
      line: 3,
      subject: "Choose the retry policy",
      discussion: "Two policies fit.",
      details: "Pick one in src/a.ts:3.",
      resolved_when: "The owner answers.",
      ...overrides,
    };
  }

  review(findings: NewFinding[], outcome: ReviewOutcome): Review {
    return {
      findings,
      prior_findings: [],
      outcome,
      outcome_reason: "Reviewed the whole pull request.",
      contract_version: 1,
      schema_revision: 1,
      head_sha: this.HEAD,
      review_complete: true,
      summary: "Reviewed.",
      remaining_risk: "None.",
      extensions: {
        flight_rules: {
          charterCoverage: { charters: ["coding-charter"], mandates: [{ id: "M-1", charter: "coding-charter", state: "reviewed", files: ["src/a.ts"] }] },
          lint: { status: "absent", detail: "No linter runs in strict mode." },
          counts: { tierA: 0, tierB: 0, holistic: 1 },
        },
      },
    };
  }

  followUpEntry(overrides: Partial<OptionalNitpickEntry> = {}): OptionalNitpickEntry {
    return {
      fingerprint: "0123456789abcdef",
      path: "src/a.ts",
      line: 3,
      severity: "minor",
      subject: "Extract the retry policy",
      details: "Move the retry loop out of src/a.ts into its own class.",
      ...overrides,
    };
  }

  followUpBundle(...entries: OptionalNitpickEntry[]): OptionalNitpickBundle {
    return { version: 1, entries };
  }

  followUpJson(body: string): string {
    return /^(`{3,})json\n([\s\S]*?)\n\1$/m.exec(body)![2]!;
  }

  followUpComment(id: number, body: string, user = this.BOT, updatedAt = "2026-01-01T00:00:00Z") {
    return { id, body, user, html_url: `https://github.com/o/r/pull/7#issuecomment-${id}`, created_at: "2026-01-01T00:00:00Z", updated_at: updatedAt };
  }

  summaryComment(body: string, user = this.BOT) {
    return { id: 77, body, user, html_url: "https://github.com/o/r/pull/7#issuecomment-77", created_at: "x", updated_at: "x" };
  }
}

export const reviewFixtures = new ReviewFixtures();
