import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import type { ReviewState } from "@good-ground-collective/flight-rules/review";
import type { IssueComment } from "#src/pull-request/models/wire/pull-request-wire.js";
import type { PullSnapshot } from "#src/pull-request/models/snapshot/pull-snapshot.js";
import {
  SUMMARY_MARKER,
  type ActionableEntry,
  type InformationalEntry,
  type LocatedRecord,
  type RecordLocation,
  type RecoveredState,
} from "#src/review/state/models/recovered-state/recovered-state.js";

interface ReadableSummary {
  id: number;
  updated: string;
  state: ReviewState;
}

interface Findings {
  found: LocatedRecord[];
  problems: string[];
}

/** Rebuilds the review state a previous pass saved on the pull request. */
export interface StateRecovery {
  recover(snapshot: PullSnapshot, trustedIds: number[]): RecoveredState;
}

/**
 * Rebuilds the portable state (contract §6.1) from GitHub: the summary index plus every finding marker
 * authored by a trusted reviewer identity. Markers anywhere else are ignored, and unrecoverable index
 * entries are reported so the pass ends INCOMPLETE instead of dropping a blocker.
 */
export class MarkerStateRecovery implements StateRecovery {
  private readonly codec = new JsonReviewCodec();

  recover(snapshot: PullSnapshot, trustedIds: number[]): RecoveredState {
    const problems: string[] = [];
    const notes: string[] = [];

    const summaries = snapshot.issueComments.filter(
      (comment) => this.isTrusted(comment.user?.id, trustedIds) && (comment.body ?? "").includes(SUMMARY_MARKER),
    );
    const readable: ReadableSummary[] = [];
    let stateUnreadable = false;
    for (const comment of summaries) {
      const outcome = this.readSummary(comment, trustedIds);
      if ("problem" in outcome) {
        stateUnreadable = true;
        problems.push(outcome.problem);
      } else {
        readable.push(outcome);
      }
    }
    if (readable.length > 1) notes.push(`found ${readable.length} readable summary comments; using the most recently updated`);
    const summary = readable.sort((a, b) => b.updated.localeCompare(a.updated))[0];
    const state = summary?.state;

    const findings = this.readAllFindings(snapshot, trustedIds);
    problems.push(...findings.problems);
    const byId = new Map<string, LocatedRecord[]>();
    for (const entry of findings.found) byId.set(entry.record.finding.id, [...(byId.get(entry.record.finding.id) ?? []), entry]);

    const records: LocatedRecord[] = [];
    const unrecovered: ActionableEntry[] = [];
    const indexed = new Set<string>();
    for (const entry of state?.records ?? []) {
      if (entry.status === "informational") continue;
      indexed.add(entry.id);
      const copies = byId.get(entry.id) ?? [];
      const located = copies.find((candidate) => this.sameLocation(candidate.location, entry.location));
      if (located === undefined) {
        problems.push(`finding ${entry.id} (${entry.status}) is indexed but its marker is missing`);
        unrecovered.push(entry);
        continue;
      }
      if (copies.length > 1)
        notes.push(`finding ${entry.id} has ${copies.length - 1} duplicate marker${copies.length === 2 ? "" : "s"} besides its indexed one`);
      if (located.record.status !== entry.status)
        notes.push(`finding ${entry.id} is ${located.record.status} in its marker but ${entry.status} in the index`);
      records.push(located);
    }
    for (const [id, entries] of byId) {
      if (indexed.has(id)) continue;
      if (entries.length > 1) problems.push(`orphan finding ${id} appears in ${entries.length} places`);
      notes.push(`recovered unindexed finding ${id} from a partial post`);
      records.push(entries[0]!);
    }

    const informational = (state?.records ?? []).filter(
      (entry): entry is InformationalEntry => entry.status === "informational",
    );
    return { summaryCommentId: summary?.id ?? null, state, records, informational, unrecovered, stateUnreadable, problems, notes };
  }

  /**
   * Every trusted summary is parsed: an unreadable one may hold the only index of earlier records, so it
   * keeps every pass INCOMPLETE (and is never overwritten) until a human repairs or deletes it.
   */
  private readSummary(comment: IssueComment, trustedIds: number[]): ReadableSummary | { problem: string } {
    const unreadable = (reason: string): { problem: string } => ({
      problem: `summary comment ${comment.html_url} has unreadable state (${reason}); repair or delete it`,
    });

    let parsed: ReviewState | undefined;
    try {
      parsed = this.codec.readState({ body: comment.body ?? "", authorId: comment.user!.id, trustedAuthorIds: trustedIds });
    } catch (error) {
      return unreadable((error as Error).message);
    }
    if (parsed === undefined) return unreadable("it has no state marker");

    return { id: comment.id, updated: comment.updated_at, state: parsed };
  }

  private readAllFindings(snapshot: PullSnapshot, trustedIds: number[]): Findings {
    const findings: Findings = { found: [], problems: [] };
    for (const comment of snapshot.reviewComments) {
      if (this.isTrusted(comment.user?.id, trustedIds) && comment.in_reply_to_id === undefined)
        this.readFindings(findings, comment.body ?? "", comment.user!.id, { kind: "review_comment", comment_id: comment.id }, comment.html_url, trustedIds);
    }
    for (const review of snapshot.reviews) {
      if (this.isTrusted(review.user?.id, trustedIds) && review.body)
        this.readFindings(findings, review.body, review.user!.id, { kind: "review_body", review_id: review.id }, review.html_url, trustedIds);
    }
    return findings;
  }

  private readFindings(
    findings: Findings,
    body: string,
    authorId: number,
    location: RecordLocation,
    url: string,
    trustedIds: number[],
  ): void {
    try {
      for (const record of this.codec.readFindings({ body, authorId, trustedAuthorIds: trustedIds }))
        findings.found.push({ record, location, url });
    } catch (error) {
      findings.problems.push(`unreadable finding marker at ${url}: ${(error as Error).message}`);
    }
  }

  private isTrusted(id: number | undefined, trustedIds: number[]): id is number {
    return id !== undefined && trustedIds.includes(id);
  }

  private sameLocation(a: RecordLocation, b: RecordLocation): boolean {
    return a.kind === "review_comment" && b.kind === "review_comment"
      ? a.comment_id === b.comment_id
      : a.kind === "review_body" && b.kind === "review_body" && a.review_id === b.review_id;
  }
}

export const stateRecovery: StateRecovery = new MarkerStateRecovery();
