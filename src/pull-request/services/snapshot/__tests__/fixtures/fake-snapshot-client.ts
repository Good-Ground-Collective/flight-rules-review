import type { GitHubClient } from "#src/github/services/client/client.js";
import { UnexpectedFakeCallError } from "#src/github/__tests__/fixtures/fake-client-errors.js";
import type { ThreadsPage } from "#src/pull-request/models/wire/threads-page.js";

/** Answers pull request reads from canned data and threads queries from queued pages. */
export class FakeSnapshotClient implements GitHubClient {
  readonly dryRun = false;
  readonly gets: string[] = [];
  readonly paginated: string[] = [];
  readonly graphqlVariables: Record<string, unknown>[] = [];
  pull: unknown = {};
  lists: Record<string, unknown[]> = {};
  threadPages: ThreadsPage[] = [];

  async get<T>(path: string): Promise<T> {
    this.gets.push(path);
    return this.pull as T;
  }

  async paginate<T>(path: string): Promise<T[]> {
    this.paginated.push(path);
    return (this.lists[path] ?? []) as T[];
  }

  async graphql<T>(_query: string, variables: Record<string, unknown>): Promise<T> {
    this.graphqlVariables.push(variables);
    const page = this.threadPages.shift();
    if (page === undefined) throw new UnexpectedFakeCallError({ call: "graphql" });
    return page as T;
  }

  async write(): Promise<never> {
    throw new UnexpectedFakeCallError({ call: "write" });
  }

  async writeGraphql(): Promise<never> {
    throw new UnexpectedFakeCallError({ call: "writeGraphql" });
  }
}
