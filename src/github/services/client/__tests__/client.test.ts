import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubError } from "#src/github/services/client/client-errors.js";
import { FetchGitHubClient } from "#src/github/services/client/client.js";

describe("FetchGitHubClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const client = () => new FetchGitHubClient({ token: "t", apiUrl: "https://api.test", graphqlUrl: "https://api.test/graphql" });

  it("sends a POST that failed with a 5xx only once, since it may have been applied", async () => {
    const fetch = vi.fn(async () => new Response("bad gateway", { status: 502 }));
    vi.stubGlobal("fetch", fetch);
    await expect(client().write("POST", "/repos/o/r/pulls/7/reviews", { body: "x" })).rejects.toBeInstanceOf(GitHubError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a GET that failed with a 5xx", "GET", 502],
    ["a POST that was rate limited", "POST", 429],
  ] as const)("retries %s", async (_case, method, status) => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const pending = method === "GET" ? client().get("/repos/o/r") : client().write("POST", "/repos/o/r/issues/7/comments", { body: "x" });
    await vi.runAllTimersAsync();
    await expect(pending).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
