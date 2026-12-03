import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { EvalInputSchema } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import { UnknownCaseError } from "#src/eval/services/case-store/case-store-errors.js";
import { DirectoryPlanEvalCommand } from "#src/eval/sharding/services/plan-eval-command/plan-eval-command.js";
import { DuplicateCaseIdsError } from "#src/eval/sharding/services/plan-eval-command/plan-eval-command-errors.js";
import { NoCasesToPlanError } from "#src/eval/sharding/services/shard-planner/shard-planner-errors.js";

describe("DirectoryPlanEvalCommand", () => {
  let root: string;
  let stdout: string[];

  const addCases = (...ids: string[]) => {
    for (const id of ids) {
      mkdirSync(join(root, "cases", id), { recursive: true });
      writeFileSync(join(root, "cases", id, "case.json"), "{}");
    }
  };
  const command = (env: Record<string, string> = {}) =>
    new DirectoryPlanEvalCommand({
      environment: { evalInput: () => EvalInputSchema.parse({ EVAL_MODE: "plan", EVAL_CASES_DIR: join(root, "cases"), GITHUB_OUTPUT: join(root, "output.txt"), ...env }) },
    });
  const outputs = () => Object.fromEntries(readFileSync(join(root, "output.txt"), "utf8").trim().split("\n").map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "plan-command-"));
    stdout = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("writes the matrix, shard count and parallelism to the GitHub output file", async () => {
    addCases("case-b", "case-a", "case-c");

    const exitCode = await command({ EVAL_REPEATS: "2", EVAL_SHARD_MAX_RUNS: "2", EVAL_MAX_PARALLEL: "2", EVAL_COST_CAP_USD: "8" }).run();

    expect(exitCode).toBe(0);
    expect(outputs()["shard-count"]).toBe("4");
    expect(outputs()["max-parallel"]).toBe("2");
    expect(JSON.parse(outputs().matrix ?? "")).toEqual({
      include: [
        { index: 0, repeat: 0, case_ids: "case-a,case-b", cost_cap_usd: "2" },
        { index: 1, repeat: 0, case_ids: "case-c", cost_cap_usd: "2" },
        { index: 2, repeat: 1, case_ids: "case-a,case-b", cost_cap_usd: "2" },
        { index: 3, repeat: 1, case_ids: "case-c", cost_cap_usd: "2" },
      ],
    });
  });

  it("plans only the first N cases by id when a case limit is given, and all of them for 0", async () => {
    addCases("case-a", "case-b", "case-c");

    await command({ EVAL_CASE_LIMIT: "2" }).run();
    expect(JSON.parse(outputs().matrix ?? "").include[0].case_ids).toBe("case-a,case-b");

    rmSync(join(root, "output.txt"));
    await command({ EVAL_CASE_LIMIT: "0" }).run();
    expect(JSON.parse(outputs().matrix ?? "").include[0].case_ids).toBe("case-a,case-b,case-c");
  });

  it("plans only the cases EVAL_CASE_IDS names, in that order", async () => {
    addCases("case-a", "case-b", "case-c");

    await command({ EVAL_CASE_IDS: "case-c,case-a" }).run();

    expect(JSON.parse(outputs().matrix ?? "").include[0].case_ids).toBe("case-c,case-a");
  });

  it("fails with UnknownCaseError when EVAL_CASE_IDS names a case that does not exist", async () => {
    addCases("case-a");

    await expect(command({ EVAL_CASE_IDS: "case-a,case-z" }).run()).rejects.toThrow(new UnknownCaseError({ caseId: "case-z", directory: join(root, "cases") }));
  });

  it("fails with DuplicateCaseIdsError when EVAL_CASE_IDS repeats a case", async () => {
    addCases("case-a", "case-b");

    await expect(command({ EVAL_CASE_IDS: "case-a,case-b,case-a" }).run()).rejects.toThrow(new DuplicateCaseIdsError({ caseIds: ["case-a"] }));
  });

  it("prints the outputs when there is no GitHub output file", async () => {
    addCases("case-a");
    const printing = new DirectoryPlanEvalCommand({ environment: { evalInput: () => EvalInputSchema.parse({ EVAL_CASES_DIR: join(root, "cases"), GITHUB_OUTPUT: "" }) } });

    await printing.run();

    expect(stdout.join("")).toContain("shard-count=1");
  });

  it("fails with a named error when the cases folder is missing or empty", async () => {
    await expect(command().run()).rejects.toThrow(NoCasesToPlanError);

    mkdirSync(join(root, "cases"));
    await expect(command().run()).rejects.toThrow(NoCasesToPlanError);
  });

  it("fails at plan time on a case id that is not a slug", async () => {
    addCases("case-a", "Bad_Id");

    await expect(command().run()).rejects.toThrow(ZodError);
  });

  describe("lens passes", () => {
    const shardCaseIds = () => (JSON.parse(outputs().matrix ?? "") as { include: { case_ids: string }[] }).include.map((shard) => shard.case_ids);

    it("plans with lens passes, giving each shard as few cases as keep its sessions at EVAL_SHARD_MAX_RUNS", async () => {
      addCases("case-a", "case-b", "case-c", "case-d");

      await command({ EVAL_SHARD_MAX_RUNS: "4", EVAL_ENSEMBLE_LENSES: "correctness" }).run();

      expect(shardCaseIds()).toEqual(["case-a,case-b", "case-c,case-d"]);
    });

    it("counts the passes from EVAL_PASSES as well", async () => {
      addCases("case-a", "case-b", "case-c");

      await command({ EVAL_SHARD_MAX_RUNS: "4", EVAL_PASSES: "4" }).run();

      expect(shardCaseIds()).toEqual(["case-a", "case-b", "case-c"]);
    });

    it("keeps at least one case in a shard", async () => {
      addCases("case-a", "case-b");

      await command({ EVAL_SHARD_MAX_RUNS: "2", EVAL_PASSES: "4" }).run();

      expect(shardCaseIds()).toEqual(["case-a", "case-b"]);
    });

    it("fails the plan when EVAL_PASSES and EVAL_ENSEMBLE_LENSES disagree", async () => {
      addCases("case-a");

      await expect(command({ EVAL_PASSES: "2", EVAL_ENSEMBLE_LENSES: "correctness,design" }).run()).rejects.toThrow(/make 3 passes/);
    });
  });
});
