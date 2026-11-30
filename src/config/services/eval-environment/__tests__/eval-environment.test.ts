import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";

describe("ProcessEvalEnvironment", () => {
  const evalInput = () => new ProcessEvalEnvironment().evalInput();

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads the cache directory from EVAL_CACHE_DIR", () => {
    vi.stubEnv("EVAL_CACHE_DIR", "/var/eval-cache");
    expect(evalInput().EVAL_CACHE_DIR).toBe("/var/eval-cache");
  });

  it("falls back to a directory under the OS temp dir", () => {
    vi.stubEnv("EVAL_CACHE_DIR", undefined);
    expect(evalInput().EVAL_CACHE_DIR).toBe(join(tmpdir(), "flight-rules-review-eval"));
  });

  it("defaults to one claude review of every case with no cost cap", () => {
    const input = evalInput();
    expect(input).toMatchObject({ EVAL_REPEATS: 1, EVAL_REVIEWER: "claude", EVAL_CLAUDE_BIN: "claude", EVAL_OUT_DIR: "eval/out" });
    expect([input.EVAL_CASE_LIMIT, input.EVAL_REPEAT_INDEX, input.EVAL_COST_CAP_USD]).toEqual([undefined, undefined, undefined]);
  });

  it("coerces numeric inputs and treats blank optional inputs as unset", () => {
    vi.stubEnv("EVAL_REPEATS", "3");
    vi.stubEnv("EVAL_CASE_LIMIT", "");
    vi.stubEnv("EVAL_REPEAT_INDEX", "2");
    vi.stubEnv("EVAL_COST_CAP_USD", "12.5");
    const input = evalInput();
    expect(input).toMatchObject({ EVAL_REPEATS: 3, EVAL_REPEAT_INDEX: 2, EVAL_COST_CAP_USD: 12.5 });
    expect(input.EVAL_CASE_LIMIT).toBeUndefined();
  });

  it("accepts repeats and case limits at their caps and rejects them above", () => {
    vi.stubEnv("EVAL_REPEATS", "10");
    vi.stubEnv("EVAL_CASE_LIMIT", "500");
    expect(evalInput()).toMatchObject({ EVAL_REPEATS: 10, EVAL_CASE_LIMIT: 500 });

    vi.stubEnv("EVAL_REPEATS", "11");
    expect(evalInput).toThrow(ZodError);

    vi.stubEnv("EVAL_REPEATS", "1");
    vi.stubEnv("EVAL_CASE_LIMIT", "501");
    expect(evalInput).toThrow(ZodError);
  });

  it("rejects a reviewer that is not claude, oracle or empty", () => {
    vi.stubEnv("EVAL_REVIEWER", "gpt");
    expect(evalInput).toThrow(ZodError);
  });
});
