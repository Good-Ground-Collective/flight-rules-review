import { JsonReviewCodec } from "@good-ground-collective/flight-rules/review";
import type { GitHubClient } from "#src/github/services/client/client.js";
import type { PullSnapshot } from "#src/pull-request/models/wire/pull-request-wire.js";
import type { PublishedRecord } from "#src/review/publishing/models/summary-input/summary-input.js";
import type { RecordLocation } from "#src/review/state/models/recovered-state/recovered-state.js";

/** Finds and resolves the review threads that belong to findings the app has closed. */
export interface ThreadResolver {
  /** The finding ID a comment's marker carries, or undefined when it has none or is unreadable. */
  markerId(body: string | null): string | undefined;
  /** Root comments the app wrote, by the finding ID their marker carries; each marker is parsed once. */
  markerRoots(snapshot: PullSnapshot, botId: number): Map<string, number[]>;
  /**
   * Threads to resolve for a closed finding: the thread at its indexed location plus every other unresolved
   * thread whose root is a marker the app wrote for the same finding ID (a duplicate from an earlier post).
   */
  threadsFor(threads: PullSnapshot["threads"], roots: Map<string, number[]>, findingId: string, location: RecordLocation): string[];
  /** Thread IDs to resolve for every closed record in a pass, without duplicates. */
  queuedResolutions(snapshot: PullSnapshot, botId: number, published: PublishedRecord[]): string[];
  resolveThreads(client: GitHubClient, threadIds: string[]): Promise<string[]>;
}

export class GitHubThreadResolver implements ThreadResolver {
  private readonly codec = new JsonReviewCodec();

  markerId(body: string | null): string | undefined {
    try {
      return this.codec.parseFinding(body ?? "")?.finding.id;
    } catch {
      return undefined;
    }
  }

  markerRoots(snapshot: PullSnapshot, botId: number): Map<string, number[]> {
    const roots = new Map<string, number[]>();
    for (const comment of snapshot.reviewComments) {
      if (comment.user?.id !== botId || comment.in_reply_to_id !== undefined) continue;
      const id = this.markerId(comment.body);
      if (id !== undefined) roots.set(id, [...(roots.get(id) ?? []), comment.id]);
    }
    return roots;
  }

  threadsFor(threads: PullSnapshot["threads"], roots: Map<string, number[]>, findingId: string, location: RecordLocation): string[] {
    const ids = new Set(roots.get(findingId) ?? []);
    if (location.kind === "review_comment") ids.add(location.comment_id);
    return threads.filter((thread) => !thread.isResolved && thread.rootCommentId !== null && ids.has(thread.rootCommentId)).map((thread) => thread.id);
  }

  queuedResolutions(snapshot: PullSnapshot, botId: number, published: PublishedRecord[]): string[] {
    const resolutions: string[] = [];
    const roots = this.markerRoots(snapshot, botId);
    for (const entry of published) {
      if (entry.record.status === "open") continue;
      for (const thread of this.threadsFor(snapshot.threads, roots, entry.record.finding.id, entry.location))
        if (!resolutions.includes(thread)) resolutions.push(thread);
    }
    return resolutions;
  }

  async resolveThreads(client: GitHubClient, threadIds: string[]): Promise<string[]> {
    const problems: string[] = [];
    for (const threadId of threadIds) {
      try {
        await client.writeGraphql("mutation($id:ID!){resolveReviewThread(input:{threadId:$id}){thread{id}}}", { id: threadId });
      } catch (error) {
        problems.push(`could not resolve thread ${threadId}: ${(error as Error).message}`);
      }
    }
    return problems;
  }
}

export const threadResolver: ThreadResolver = new GitHubThreadResolver();
