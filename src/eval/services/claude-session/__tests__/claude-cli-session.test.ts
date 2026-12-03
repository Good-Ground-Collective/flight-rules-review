import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { FakeClaudeBinary } from "#src/eval/__tests__/fixtures/fake-claude-binary.js";
import { ClaudeCliSession } from "#src/eval/services/claude-session/claude-cli-session.js";
import { REVIEWER_ALLOWED_TOOLS, REVIEWER_DISALLOWED_TOOLS } from "#src/review/result/models/reviewer-session/reviewer-session.js";

describe("ClaudeCliSession", () => {
  const fake = new FakeClaudeBinary();
  const roots: string[] = [];
  const stream = [{ type: "system" }, { type: "result", subtype: "success", structured_output: { ok: 1 }, total_cost_usd: 0.5 }];

  const sessionFor = (claudeBin: string, timeoutMs = 20_000) => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "claude-session-")));
    roots.push(root);
    const session = new ClaudeCliSession({ claudeBin, timeoutMs, outDir: join(root, "out") });
    const request = { caseId: "case-a", run: 2, passId: "primary", model: "claude-test", maxTurns: 7, workspace: root, contextDir: join(root, "context"), prompt: "Review it.", schema: { type: "object" } };
    return { session, request, root };
  };

  afterAll(() => {
    fake.dispose();
    for (const root of roots) rmSync(root, { recursive: true, force: true });
  });

  it("runs from the case worktree with the action's flags and the prompt on standard input", async () => {
    const claudeBin = fake.install({ stdout: stream.map((message) => JSON.stringify(message)).join("\n") });
    const { session, request, root } = sessionFor(claudeBin);

    await session.run(request);

    const args = fake.args(claudeBin);
    const valueOf = (flag: string) => args[args.indexOf(flag) + 1];
    expect(args.slice(0, 4)).toEqual(["-p", "--output-format", "stream-json", "--verbose"]);
    expect(valueOf("--model")).toBe("claude-test");
    expect(valueOf("--max-turns")).toBe("7");
    expect(valueOf("--add-dir")).toBe(join(root, "context"));
    expect(valueOf("--json-schema")).toBe('{"type":"object"}');
    expect(valueOf("--allowed-tools")).toBe(REVIEWER_ALLOWED_TOOLS.join(","));
    expect(valueOf("--disallowed-tools")).toBe(REVIEWER_DISALLOWED_TOOLS.join(","));
    expect(valueOf("--setting-sources")).toBe("project,local");
    expect(args).not.toContain("--bare");
    expect(fake.stdin(claudeBin)).toBe("Review it.");
    expect(fake.workingDirectory(claudeBin)).toBe(root);
  });

  it("writes the stream as a JSON array to <out>/<case>/<run>/<pass>.json", async () => {
    const claudeBin = fake.install({ stdout: `${stream.map((message) => JSON.stringify(message)).join("\n")}\n{"type":"assis` });
    const { session, request, root } = sessionFor(claudeBin);

    const run = await session.run(request);

    expect(run).toEqual({ executionFile: join(root, "out", "case-a", "2", "primary.json"), timedOut: false });
    expect(JSON.parse(readFileSync(run.executionFile, "utf8"))).toEqual(stream);
  });

  it("runs a lens pass with its own model and turns and keeps its transcript beside the primary's", async () => {
    const claudeBin = fake.install({ stdout: stream.map((message) => JSON.stringify(message)).join("\n") });
    const { session, request, root } = sessionFor(claudeBin);

    const run = await session.run({ ...request, passId: "lens-1", model: "claude-lens", maxTurns: 40 });

    const args = fake.args(claudeBin);
    expect(args[args.indexOf("--model") + 1]).toBe("claude-lens");
    expect(args[args.indexOf("--max-turns") + 1]).toBe("40");
    expect(run.executionFile).toBe(join(root, "out", "case-a", "2", "lens-1.json"));
  });

  it("reports a session the wall-clock limit interrupted and keeps its partial transcript", async () => {
    const claudeBin = fake.install({ stdout: `${JSON.stringify(stream[0])}\n`, hangSeconds: 30 });
    const { session, request } = sessionFor(claudeBin, 3000);

    const run = await session.run(request);

    expect(run.timedOut).toBe(true);
    expect(JSON.parse(readFileSync(run.executionFile, "utf8"))).toEqual([stream[0]]);
  });
});
