import type { ThreadsPage } from "#src/pull-request/models/wire/threads-page.js";

type ThreadNode = ThreadsPage["repository"]["pullRequest"]["reviewThreads"]["nodes"][number];
type Resolver = NonNullable<ThreadNode["resolvedBy"]>;

/** Builds review thread nodes and pages in the shape the threads GraphQL query returns. */
export interface ThreadPageBuilder {
  thread(id: string, resolver: Resolver | null, rootId: number | null): ThreadNode;
  page(nodes: ThreadNode[], endCursor: string | null): ThreadsPage;
}

/** Builds the GraphQL response shape for review thread pages. */
export class GraphqlThreadPageBuilder implements ThreadPageBuilder {
  thread(id: string, resolver: Resolver | null, rootId: number | null): ThreadNode {
    return {
      id,
      isResolved: resolver !== null,
      resolvedBy: resolver,
      comments: { nodes: rootId === null ? [] : [{ databaseId: rootId }] },
    };
  }

  page(nodes: ThreadNode[], endCursor: string | null): ThreadsPage {
    return {
      repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes } } },
    };
  }
}

export const threadPageBuilder: ThreadPageBuilder = new GraphqlThreadPageBuilder();
