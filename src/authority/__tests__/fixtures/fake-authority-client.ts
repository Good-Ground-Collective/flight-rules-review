import { z } from "zod";
import type { GitHubClient } from "#src/github/services/client/client.js";
import { UnexpectedFakeCallError } from "#src/github/__tests__/fixtures/fake-client-errors.js";

const FakeAuthorityClientPropsSchema = z.object({
  routes: z.record(z.string(), z.unknown()).default({}),
});
export type FakeAuthorityClientProps = z.input<typeof FakeAuthorityClientPropsSchema>;

/** Answers REST reads from canned routes; a route holding an Error fails that read. */
export class FakeAuthorityClient implements GitHubClient {
  readonly dryRun = false;
  readonly gets: string[] = [];
  private readonly routes: Record<string, unknown>;

  constructor(props: FakeAuthorityClientProps = {}) {
    this.routes = FakeAuthorityClientPropsSchema.parse(props).routes;
  }

  async get<T>(path: string): Promise<T> {
    this.gets.push(path);
    const answer = this.routes[path];
    if (answer instanceof Error) throw answer;
    if (answer === undefined) throw new UnexpectedFakeCallError({ call: `get ${path}` });
    return answer as T;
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
