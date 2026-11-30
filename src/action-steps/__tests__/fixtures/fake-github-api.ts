import { vi } from "vitest";

/** Answers the action's `fetch` calls from canned JSON by request path, and records each request. */
export class FakeGitHubApi {
  readonly requests: string[] = [];
  readonly routes = new Map<string, unknown>();

  install(): void {
    vi.stubGlobal("fetch", async (url: string, init?: { method?: string }) => {
      const path = new URL(url).pathname;
      this.requests.push(`${init?.method ?? "GET"} ${path}`);
      const body = this.routes.get(path);
      if (body === undefined) return new Response(JSON.stringify({ message: "not found" }), { status: 404 });
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    });
  }
}
