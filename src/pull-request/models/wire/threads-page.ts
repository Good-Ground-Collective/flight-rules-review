export interface ThreadsPage {
  repository: {
    pullRequest: {
      reviewThreads: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: {
          id: string;
          isResolved: boolean;
          resolvedBy: { login: string; databaseId: number | null; __typename: string } | null;
          comments: { nodes: { databaseId: number | null }[] };
        }[];
      };
    };
  };
}
