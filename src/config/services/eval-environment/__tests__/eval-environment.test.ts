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

  it("reads the baseline path from EVAL_BASELINE_PATH", () => {
    vi.stubEnv("EVAL_BASELINE_PATH", "eval/results/baseline.json");
    expect(evalInput().EVAL_BASELINE_PATH).toBe("eval/results/baseline.json");
  });

  it("compares with no baseline when EVAL_BASELINE_PATH is blank, as eval.yml passes it on a run without one", () => {
    vi.stubEnv("EVAL_BASELINE_PATH", "");
    expect(evalInput().EVAL_BASELINE_PATH).toBeUndefined();

    vi.stubEnv("EVAL_BASELINE_PATH", "  ");
    expect(evalInput().EVAL_BASELINE_PATH).toBeUndefined();
  });

  it("defaults to one claude review of every case with no cost cap", () => {
    const input = evalInput();
    expect(input).toMatchObject({ EVAL_REPEATS: 1, EVAL_REVIEWER: "claude", EVAL_CLAUDE_BIN: "claude", EVAL_OUT_DIR: "eval/out" });
    expect([input.EVAL_CASE_LIMIT, input.EVAL_REPEAT_INDEX, input.EVAL_COST_CAP_USD]).toEqual([undefined, undefined, undefined]);
  });

  it("leaves file coverage optional unless EVAL_REQUIRE_FILE_COVERAGE is true", () => {
    expect(evalInput().EVAL_REQUIRE_FILE_COVERAGE).toBe(false);

    vi.stubEnv("EVAL_REQUIRE_FILE_COVERAGE", "true");
    expect(evalInput().EVAL_REQUIRE_FILE_COVERAGE).toBe(true);

    vi.stubEnv("EVAL_REQUIRE_FILE_COVERAGE", "");
    expect(evalInput().EVAL_REQUIRE_FILE_COVERAGE).toBe(false);
  });

  describe("lens passes", () => {
    it("runs the primary pass alone by default", () => {
      const input = evalInput();

      expect(input).toMatchObject({ EVAL_PASSES: 1, EVAL_ENSEMBLE_LENSES: [] });
      expect([input.EVAL_LENS_MODEL, input.EVAL_LENS_MAX_TURNS]).toEqual([undefined, undefined]);
    });

    it("takes the first lenses in order from EVAL_PASSES", () => {
      vi.stubEnv("EVAL_PASSES", "3");

      expect(evalInput()).toMatchObject({ EVAL_PASSES: 3, EVAL_ENSEMBLE_LENSES: ["correctness", "design"] });
    });

    it("counts the passes from the lenses EVAL_ENSEMBLE_LENSES names, in the order given", () => {
      vi.stubEnv("EVAL_PASSES", "");
      vi.stubEnv("EVAL_ENSEMBLE_LENSES", "testing, design");
      vi.stubEnv("EVAL_LENS_MODEL", "claude-sonnet-5-5");
      vi.stubEnv("EVAL_LENS_MAX_TURNS", "40");

      expect(evalInput()).toMatchObject({ EVAL_PASSES: 3, EVAL_ENSEMBLE_LENSES: ["testing", "design"], EVAL_LENS_MODEL: "claude-sonnet-5-5", EVAL_LENS_MAX_TURNS: 40 });
    });

    it("accepts EVAL_PASSES and EVAL_ENSEMBLE_LENSES that agree", () => {
      vi.stubEnv("EVAL_PASSES", "2");
      vi.stubEnv("EVAL_ENSEMBLE_LENSES", "testing");

      expect(evalInput()).toMatchObject({ EVAL_PASSES: 2, EVAL_ENSEMBLE_LENSES: ["testing"] });
    });

    it("refuses EVAL_PASSES and EVAL_ENSEMBLE_LENSES that disagree", () => {
      vi.stubEnv("EVAL_PASSES", "2");
      vi.stubEnv("EVAL_ENSEMBLE_LENSES", "correctness,design");

      expect(evalInput).toThrow(ZodError);
      expect(evalInput).toThrow(/EVAL_PASSES is 2, but EVAL_ENSEMBLE_LENSES names 2 lenses, which make 3 passes/);
    });

    it("refuses more than the primary pass and three lenses", () => {
      vi.stubEnv("EVAL_PASSES", "5");

      expect(evalInput).toThrow(ZodError);
    });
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

});
