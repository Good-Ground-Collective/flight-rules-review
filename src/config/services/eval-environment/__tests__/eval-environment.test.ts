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

  it("defaults to the run mode, the planted-bugs cases and one parallel shard", () => {
    vi.stubEnv("GITHUB_OUTPUT", undefined);
    vi.stubEnv("GITHUB_STEP_SUMMARY", undefined);
    const input = evalInput();
    expect(input).toMatchObject({ EVAL_MODE: "run", EVAL_CASES_DIR: "eval/datasets/planted-bugs/cases", EVAL_MAX_PARALLEL: 1, EVAL_SHARD_MAX_RUNS: 10, EVAL_SHARDS_DIR: "eval/shards" });
    expect([input.EVAL_CASE_IDS, input.EVAL_EXPECTED_SHARDS, input.GITHUB_OUTPUT, input.GITHUB_STEP_SUMMARY]).toEqual([undefined, undefined, undefined, undefined]);
  });

  it("resolves the cases folder from the dataset unless a folder is given", () => {
    vi.stubEnv("EVAL_DATASET", "mined");
    expect(evalInput().EVAL_CASES_DIR).toBe("eval/datasets/mined/cases");

    vi.stubEnv("EVAL_CASES_DIR", "/elsewhere");
    expect(evalInput().EVAL_CASES_DIR).toBe("/elsewhere");
  });

  it("rejects a dataset that could leave the datasets folder", () => {
    vi.stubEnv("EVAL_DATASET", "../secrets");
    expect(evalInput).toThrow(ZodError);
  });

  it("splits the case ids on commas and rejects an id that is not a slug", () => {
    vi.stubEnv("EVAL_CASE_IDS", "case-a, case-b");
    expect(evalInput().EVAL_CASE_IDS).toEqual(["case-a", "case-b"]);

    vi.stubEnv("EVAL_CASE_IDS", "case-a,../b");
    expect(evalInput).toThrow(ZodError);
  });

  it("treats a case limit of 0 as every case and blank models as their defaults", () => {
    vi.stubEnv("EVAL_CASE_LIMIT", "0");
    vi.stubEnv("EVAL_MODEL", "");
    vi.stubEnv("EVAL_JUDGE_MODEL", " ");
    const input = evalInput();
    expect(input.EVAL_CASE_LIMIT).toBeUndefined();
    expect([input.EVAL_MODEL, input.EVAL_JUDGE_MODEL]).toEqual(["claude-opus-5-5", "claude-sonnet-5-5"]);
  });

  it("rejects more than four parallel shards and an unknown mode", () => {
    vi.stubEnv("EVAL_MAX_PARALLEL", "5");
    expect(evalInput).toThrow(ZodError);

    vi.stubEnv("EVAL_MAX_PARALLEL", "1");
    vi.stubEnv("EVAL_MODE", "deploy");
    expect(evalInput).toThrow(ZodError);
  });

  it("defaults the judge-agreement inputs to a 40-pair sample at 0.90 agreement", () => {
    expect(evalInput()).toMatchObject({
      EVAL_JUDGEMENTS_PATH: "eval/out/judgements.jsonl",
      EVAL_LABELS_PATH: "eval/labels/judge-pairs.v1.jsonl",
      EVAL_VERDICTS_PATH: "eval/labels/judge-verdicts.v1.jsonl",
      EVAL_AGREEMENT_PATH: "eval/results/judge-agreement.json",
      EVAL_SAMPLE_SIZE: 40,
      EVAL_MIN_HARD_PAIRS: 8,
      EVAL_AGREEMENT_THRESHOLD: 0.9,
      EVAL_REJUDGE_REPEATS: 2,
    });
  });

  it.each(["sample", "label", "agree", "rejudge"])("accepts %s as a mode", (mode) => {
    vi.stubEnv("EVAL_MODE", mode);
    expect(evalInput().EVAL_MODE).toBe(mode);
  });

  it("rejects a threshold above 1 and a rejudge that repeats once", () => {
    vi.stubEnv("EVAL_AGREEMENT_THRESHOLD", "1.5");
    expect(evalInput).toThrow(ZodError);

    vi.stubEnv("EVAL_AGREEMENT_THRESHOLD", "0.9");
    vi.stubEnv("EVAL_REJUDGE_REPEATS", "1");
    expect(evalInput).toThrow(ZodError);
  });
});
