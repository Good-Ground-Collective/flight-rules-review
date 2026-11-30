import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";

describe("ProcessEvalEnvironment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads the cache directory from EVAL_CACHE_DIR", () => {
    vi.stubEnv("EVAL_CACHE_DIR", "/var/eval-cache");
    expect(new ProcessEvalEnvironment().evalInput().EVAL_CACHE_DIR).toBe("/var/eval-cache");
  });

  it("falls back to a directory under the OS temp dir", () => {
    vi.stubEnv("EVAL_CACHE_DIR", undefined);
    expect(new ProcessEvalEnvironment().evalInput().EVAL_CACHE_DIR).toBe(join(tmpdir(), "flight-rules-review-eval"));
  });
});
