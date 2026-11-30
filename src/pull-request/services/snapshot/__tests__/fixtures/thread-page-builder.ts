interface Resolver {
  login: string;
  databaseId: number | null;
  __typename: string;
}

/** Builds review thread nodes and pages in the shape the threads GraphQL query returns. */
export interface ThreadPageBuilder {
  thread(id: string, resolver: Resolver | null, rootId: number | null): unknown;
  page(nodes: unknown[], endCursor: string | null): unknown;
}

/** Builds the GraphQL response shape for review thread pages. */
export class GraphqlThreadPageBuilder implements ThreadPageBuilder {
  thread(id: string, resolver: Resolver | null, rootId: number | null): unknown {
    return {
      id,
      isResolved: resolver !== null,
      resolvedBy: resolver,
      comments: { nodes: rootId === null ? [] : [{ databaseId: rootId }] },
    };
  }

  page(nodes: unknown[], endCursor: string | null): unknown {
    return {
      repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes } } },
    };
  }
}

export const threadPageBuilder: ThreadPageBuilder = new GraphqlThreadPageBuilder();
