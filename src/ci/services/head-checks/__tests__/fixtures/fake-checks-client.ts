import type { GitHubClient } from "#src/github/services/client/client.js";
import { UnexpectedFakeCallError } from "#src/github/__tests__/fixtures/fake-client-errors.js";

/** Serves check-run pages and the combined status from canned payloads and records each path read. */
export class FakeChecksClient implements GitHubClient {
  readonly dryRun = false;
  readonly gets: string[] = [];

  pages: Record<string, unknown> = {};
  status: unknown = {};

  async get<T>(path: string): Promise<T> {
    this.gets.push(path);
    return (path.includes("/status") ? this.status : this.pages[/&page=(\d+)/.exec(path)?.[1] ?? ""]) as T;
  }

  async paginate(): Promise<never> {
    throw new UnexpectedFakeCallError({ call: "paginate" });
  }

  async graphql(): Promise<never> {
    throw new UnexpectedFakeCallError({ call: "graphql" });
  }

  async write(): Promise<never> {
    throw new UnexpectedFakeCallError({ call: "write" });
  }

  async writeGraphql(): Promise<never> {
    throw new UnexpectedFakeCallError({ call: "writeGraphql" });
  }
}
