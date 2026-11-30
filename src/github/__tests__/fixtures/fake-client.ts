import { GitHubError } from "#src/github/services/client/client-errors.js";
import type { GitHubClient } from "#src/github/services/client/client.js";
import { UnexpectedFakeCallError } from "#src/github/__tests__/fixtures/fake-client-errors.js";

interface WireUser {
  id: number;
  login: string;
  type: string;
}

interface WireComment {
  id: number;
  body: string;
  user: WireUser;
  html_url: string;
}

interface WireReview extends WireComment {
  commit_id: string;
  state: string;
}

interface PostedReview {
  body: string;
  commit_id: string;
  event: string;
  comments?: { body: string }[];
}

/** The App identity every wire comment and review in the fake is authored by. */
export const FAKE_BOT: Readonly<WireUser> = Object.freeze({ id: 900, login: "flight-rules-review[bot]", type: "Bot" });

/** Records every write and answers with incrementing ids. */
export class FakeClient implements GitHubClient {
  writes: { method: string; path: string; body: unknown }[] = [];
  graphqlWrites: Record<string, unknown>[] = [];
  dryRun = false;
  failOn?: (method: string, path: string, body: unknown) => Error | undefined;
  /** Like failOn, but the write takes effect before the error is thrown, as GitHub sometimes does. */
  landThenFail?: (method: string, path: string, body: unknown) => Error | undefined;
  /** Makes listing the PR's reviews and comments fail. */
  listingFails = false;
  reviewComments: Record<number, WireComment[]> = {};
  /** Reviews and root review comments created through `write`, as the PR listings return them. */
  reviews: WireReview[] = [];
  comments: WireComment[] = [];
  private next = 5000;

  async get(): Promise<never> {
    throw new UnexpectedFakeCallError({ call: "get" });
  }

  async graphql(): Promise<never> {
    throw new UnexpectedFakeCallError({ call: "graphql" });
  }

  async paginate<T>(path: string): Promise<T[]> {
    if (/\/pulls\/\d+\/(reviews|comments)$/.test(path)) {
      if (this.listingFails) throw new GitHubError({ status: 502, method: "GET", path, detail: "bad gateway" });
      return (path.endsWith("/reviews") ? this.reviews : this.comments) as T[];
    }
    const id = Number(/reviews\/(\d+)\/comments/.exec(path)?.[1]);
    return (this.reviewComments[id] ?? []) as T[];
  }

  async write<T>(method: string, path: string, body?: unknown): Promise<T> {
    const failure = this.failOn?.(method, path, body);
    if (failure) throw failure;
    this.writes.push({ method, path, body });
    const id = this.next++;
    if (method === "POST" && path.endsWith("/reviews")) {
      const posted = body as PostedReview;
      const comments = (posted.comments ?? []).map((comment, offset) => this.wireComment(id * 10 + offset, comment.body));
      this.reviewComments[id] = comments;
      this.comments.push(...comments);
      this.reviews.push(this.wireReview(id, posted));
    } else if (method === "POST" && /\/pulls\/\d+\/comments$/.test(path)) {
      this.comments.push(this.wireComment(id, (body as { body: string }).body));
    }
    const late = this.landThenFail?.(method, path, body);
    if (late) throw late;
    return { id, ...this.wireUrl(`x${id}`) } as T;
  }

  async writeGraphql(_query: string, variables: Record<string, unknown>): Promise<undefined> {
    this.graphqlWrites.push(variables);
    return undefined;
  }

  private wireUrl(anchor: string): { html_url: string } {
    return { html_url: `https://github.com/o/r/pull/7#${anchor}` };
  }

  private wireComment(id: number, body: string): WireComment {
    return { id, body, user: FAKE_BOT, ...this.wireUrl(`discussion_r${id}`) };
  }

  private wireReview(id: number, posted: PostedReview): WireReview {
    return {
      id,
      body: posted.body,
      user: FAKE_BOT,
      commit_id: posted.commit_id,
      state: posted.event,
      ...this.wireUrl(`x${id}`),
    };
  }
}
