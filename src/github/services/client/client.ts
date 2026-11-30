import { z } from "zod";
import { GitHubError } from "#src/github/services/client/client-errors.js";

/** Minimal GitHub REST/GraphQL access; every write goes through `write` or `writeGraphql` so dry runs can log instead. */
export interface GitHubClient {
  readonly dryRun: boolean;
  get<T = unknown>(path: string, accept?: string): Promise<T>;
  /** Follows `Link: rel="next"` until exhausted. */
  paginate<T>(path: string): Promise<T[]>;
  graphql<T = unknown>(query: string, variables: Record<string, unknown>): Promise<T>;
  /** A mutating call. In dry-run mode it is logged and answered with a synthetic id. */
  write<T = unknown>(method: "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T>;
  writeGraphql<T = unknown>(query: string, variables: Record<string, unknown>): Promise<T | undefined>;
}

const FetchGitHubClientPropsSchema = z.object({
  token: z.string(),
  apiUrl: z.string(),
  graphqlUrl: z.string(),
  dryRun: z.boolean().default(false),
  log: z
    .custom<(line: string) => void>((value) => typeof value === "function")
    .optional()
    .describe("Receives one line per write that dry-run mode skipped."),
});
export type FetchGitHubClientProps = z.input<typeof FetchGitHubClientPropsSchema>;

/**
 * Talks to the GitHub REST and GraphQL APIs over `fetch`.
 *
 * In dry-run mode reads still hit the API but each write is skipped: `write` returns a synthetic response,
 * `writeGraphql` returns `undefined`, and the skip is reported only when a `log` prop is supplied.
 */
export class FetchGitHubClient implements GitHubClient {
  private readonly props: z.output<typeof FetchGitHubClientPropsSchema>;
  private dryRunId = 9_000_000_000;

  constructor(props: FetchGitHubClientProps) {
    this.props = FetchGitHubClientPropsSchema.parse(props);
  }

  get dryRun(): boolean {
    return this.props.dryRun;
  }

  async get<T = unknown>(path: string, accept = "application/vnd.github+json"): Promise<T> {
    const response = await this.request("GET", path, undefined, accept);
    return (accept.includes("json") ? await response.json() : await response.text()) as T;
  }

  async paginate<T>(path: string): Promise<T[]> {
    const items: T[] = [];
    let next: string | null = `${path}${path.includes("?") ? "&" : "?"}per_page=100`;
    while (next !== null) {
      const response = await this.request("GET", next);
      items.push(...((await response.json()) as T[]));
      next = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get("link") ?? "")?.[1] ?? null;
    }
    return items;
  }

  async graphql<T = unknown>(query: string, variables: Record<string, unknown>): Promise<T> {
    const response = await fetch(this.props.graphqlUrl, {
      method: "POST",
      headers: this.headers("application/json"),
      body: JSON.stringify({ query, variables }),
    });
    const payload = (await response.json()) as { data?: T; errors?: { message: string }[] };
    if (!response.ok || payload.errors?.length)
      throw new GitHubError({
        status: response.status,
        method: "POST",
        path: "graphql",
        detail: payload.errors?.map((error) => error.message).join("; ") ?? response.statusText,
      });
    return payload.data as T;
  }

  async write<T = unknown>(method: "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
    if (this.dryRun) {
      this.props.log?.(`[dry-run] ${method} ${path} ${JSON.stringify(body ?? {}).slice(0, 400)}`);
      return { id: this.dryRunId++, node_id: "dry-run", html_url: "https://github.com/dry-run" } as T;
    }
    const response = await this.request(method, path, body);
    return (response.status === 204 ? {} : await response.json()) as T;
  }

  async writeGraphql<T = unknown>(query: string, variables: Record<string, unknown>): Promise<T | undefined> {
    if (this.dryRun) {
      this.props.log?.(`[dry-run] graphql ${JSON.stringify(variables)}`);
      return undefined;
    }
    return this.graphql<T>(query, variables);
  }

  /**
   * Retries a 429 and, except for POST, a 5xx. A POST that got a 5xx may have been applied anyway, and
   * re-sending it could publish a duplicate.
   */
  private async request(method: string, path: string, body?: unknown, accept?: string): Promise<Response> {
    const url = path.startsWith("http") ? path : `${this.props.apiUrl}${path}`;
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(url, {
        method,
        headers: this.headers(accept),
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (response.ok) return response;

      const retryable = response.status === 429 || (response.status >= 500 && method !== "POST");
      if (retryable && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
        continue;
      }
      throw new GitHubError({ status: response.status, method, path, detail: (await response.text()).slice(0, 2000) });
    }
  }

  private headers(accept = "application/vnd.github+json"): Record<string, string> {
    return {
      accept,
      authorization: `Bearer ${this.props.token}`,
      "content-type": "application/json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "flight-rules-review",
    };
  }
}
