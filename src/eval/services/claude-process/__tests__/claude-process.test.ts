import { afterAll, describe, expect, it } from "vitest";
import { FakeClaudeBinary } from "#src/eval/__tests__/fixtures/fake-claude-binary.js";
import { ExecFileClaudeProcess } from "#src/eval/services/claude-process/claude-process.js";
import { ClaudeBinaryUnavailableError } from "#src/eval/services/claude-process/claude-process-errors.js";

describe("ExecFileClaudeProcess", () => {
  const fake = new FakeClaudeBinary();

  afterAll(() => {
    fake.dispose();
  });

  it("passes the arguments and the prompt on standard input and returns standard output", async () => {
    const claudeBin = fake.install({ stdout: "hello\n" });

    const output = await new ExecFileClaudeProcess({ claudeBin }).run({ args: ["-p", "--model", "m"], stdin: "the prompt" });

    expect(output).toEqual({ stdout: "hello\n", timedOut: false });
    expect(fake.args(claudeBin)).toEqual(["-p", "--model", "m"]);
    expect(fake.stdin(claudeBin)).toBe("the prompt");
  });

  it("returns the output of a process that exits non-zero", async () => {
    const claudeBin = fake.install({ stdout: "partial\n", exitCode: 1 });

    expect(await new ExecFileClaudeProcess({ claudeBin }).run({ args: [], stdin: "" })).toEqual({ stdout: "partial\n", timedOut: false });
  });

  it("interrupts a process that outlives the wall-clock limit and keeps what it printed", async () => {
    const claudeBin = fake.install({ stdout: "before\n", hangSeconds: 30 });

    const output = await new ExecFileClaudeProcess({ claudeBin }).run({ args: [], stdin: "", timeoutMs: 3000 });

    expect(output).toEqual({ stdout: "before\n", timedOut: true });
  });

  it("throws ClaudeBinaryUnavailableError when the executable does not exist", async () => {
    const claudeBin = "/nonexistent/claude";

    await expect(new ExecFileClaudeProcess({ claudeBin }).run({ args: [], stdin: "" })).rejects.toThrow(ClaudeBinaryUnavailableError);
  });
});
