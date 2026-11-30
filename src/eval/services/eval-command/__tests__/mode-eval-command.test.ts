import { describe, expect, it, vi } from "vitest";
import { EvalInputSchema } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import type { EvalCommand } from "#src/eval/services/eval-command/eval-command.js";
import { EnvironmentModeEvalCommand } from "#src/eval/services/eval-command/mode-eval-command.js";

describe("EnvironmentModeEvalCommand", () => {
  const commands = () => ({
    plan: { run: vi.fn(async () => 11) } satisfies EvalCommand,
    run: { run: vi.fn(async () => 22) } satisfies EvalCommand,
    aggregate: { run: vi.fn(async () => 33) } satisfies EvalCommand,
    sample: { run: vi.fn(async () => 44) } satisfies EvalCommand,
    label: { run: vi.fn(async () => 55) } satisfies EvalCommand,
    agree: { run: vi.fn(async () => 66) } satisfies EvalCommand,
    rejudge: { run: vi.fn(async () => 77) } satisfies EvalCommand,
  });
  const modeCommand = (env: Record<string, string>, fakes = commands()) => ({
    fakes,
    command: new EnvironmentModeEvalCommand({ environment: { evalInput: () => EvalInputSchema.parse(env) }, ...fakes }),
  });

  it.each([
    ["plan", 11],
    ["run", 22],
    ["aggregate", 33],
    ["sample", 44],
    ["label", 55],
    ["agree", 66],
    ["rejudge", 77],
  ])("runs only the %s command and returns its exit code", async (mode, exitCode) => {
    const { command, fakes } = modeCommand({ EVAL_MODE: mode });

    expect(await command.run()).toBe(exitCode);
    expect(Object.values(fakes).filter((fake) => fake.run.mock.calls.length > 0)).toHaveLength(1);
  });

  it("reviews cases when no mode is given", async () => {
    const { command, fakes } = modeCommand({});

    expect(await command.run()).toBe(22);
    expect(fakes.run.run).toHaveBeenCalledOnce();
  });
});
