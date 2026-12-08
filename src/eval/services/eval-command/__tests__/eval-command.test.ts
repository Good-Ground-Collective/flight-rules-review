import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { EvalInputSchema } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { FakeClaudeBinary } from "#src/eval/__tests__/fixtures/fake-claude-binary.js";
import { promptDigest } from "#src/eval/services/prompt-digest/prompt-digest.js";
import { EvalReportJsonSchema } from "#src/eval/reporting/schemas/eval-report-file/eval-report-file-schema.js";
import { LocalOriginRepository, type OriginCommits } from "#src/eval/services/case-builder/__tests__/fixtures/local-origin-repository.js";
import { CachedClonePlantedCaseBuilder } from "#src/eval/services/case-builder/planted-case-builder.js";
import { DirectoryCaseStore } from "#src/eval/services/case-store/case-store.js";
import { EnvironmentEvalCommand } from "#src/eval/services/eval-command/eval-command.js";
import { RepositoryDist } from "#src/review/__tests__/fixtures/repository-dist.js";

describe("EnvironmentEvalCommand", () => {
  const fake = new FakeClaudeBinary();
  const root = mkdtempSync(join(tmpdir(), "eval-command-"));
  const origin = new LocalOriginRepository({ root });
  const kitHome = new RepositoryDist().path;
  const sameVerdict = JSON.stringify({ type: "result", total_cost_usd: 0.25, structured_output: { same: true, reason: "Same defect." } });
  const usageLimit = JSON.stringify({ type: "result", subtype: "success", is_error: true, result: "You've hit your limit · resets 7am (UTC)" });
  const { PATH, HOME } = new ProcessEvalEnvironment().evalInput();
  let commits: OriginCommits;
  let runCount = 0;

  const outDirectory = () => join(root, `out-${runCount}`);

  const command = (claudeStdout: string, env: Record<string, string> = {}) => {
    runCount += 1;
    const claudeBin = fake.install({ stdout: claudeStdout, sequence: ["2.1.322 (Claude Code)\n"] });
    const input = EvalInputSchema.parse({
      EVAL_CASES_DIR: origin.casesDir,
      EVAL_CACHE_DIR: origin.cacheDir,
      EVAL_OUT_DIR: outDirectory(),
      EVAL_CLAUDE_BIN: claudeBin,
      EVAL_REVIEWER: "oracle",
      KIT_HOME: kitHome,
      PATH,
      HOME,
      ...env,
    });
    return { claudeBin, run: () => new EnvironmentEvalCommand({ environment: { evalInput: () => input } }).run() };
  };

  const report = () => EvalReportJsonSchema.parse(readFileSync(join(outDirectory(), "eval-report.json"), "utf8"));
  const judgements = () => readFileSync(join(outDirectory(), "judgements.jsonl"), "utf8").trimEnd().split("\n").map((line) => JSON.parse(line));

  beforeAll(() => {
    commits = origin.create();
    const builder = new CachedClonePlantedCaseBuilder({
      store: new DirectoryCaseStore({ directory: origin.casesDir }),
      cacheDir: origin.cacheDir,
      remoteBaseUrl: origin.remoteBaseUrl,
      gitPassthrough: { PATH, HOME },
    });
    for (const caseId of ["case-a", "case-b"]) {
      origin.writeCase({ caseId }, commits);
      builder.build(caseId, { record: true });
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(() => {
    fake.dispose();
    rmSync(root, { recursive: true, force: true });
  });

  it("reviews every case at every repeat with the oracle reviewer, runs no review session and writes the report", async () => {
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const { claudeBin, run } = command(sameVerdict, { EVAL_REPEATS: "2" });

    expect(await run()).toBe(0);

    const written = report();
    expect(written.cases.map((entry) => `${entry.caseId}:${entry.run}`)).toEqual(["case-a:0", "case-b:0", "case-a:1", "case-b:1"]);
    expect(written.cases.every((entry) => entry.valid && entry.reviewer === "oracle" && entry.score?.recall === 1)).toBe(true);
    expect(written.meta).toMatchObject({ reviewer: "oracle", claudeCodeVersion: "2.1.322 (Claude Code)", truncated: false });
    expect(written.meta.model).toBeUndefined();
    expect(written.noiseFloor[0]).toMatchObject({ repeats: 2, recall: { mean: 1 } });
    expect(judgements()).toHaveLength(4);
    expect(fake.calls(claudeBin)).toBe(1 + 4);
    expect(stdout).toHaveBeenCalledWith(expect.stringContaining("Reviewed 4 runs, 0 invalid"));
  });

  it("records in the report whether file coverage was required", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    await command(sameVerdict, { EVAL_REPEAT_INDEX: "0", EVAL_CASE_IDS: "case-a" }).run();
    expect(report().meta.requireFileCoverage).toBe(false);

    await command(sameVerdict, { EVAL_REPEAT_INDEX: "0", EVAL_CASE_IDS: "case-a", EVAL_REQUIRE_FILE_COVERAGE: "true" }).run();
    expect(report().meta.requireFileCoverage).toBe(true);
  });

  describe("lens meta", () => {
    const lensEnv = { EVAL_REPEAT_INDEX: "0", EVAL_CASE_IDS: "case-a", EVAL_MODEL: "primary-model", EVAL_MAX_TURNS: "50" };

    it("records the lens settings, the template's sha256 and each lens addendum's sha256", async () => {
      vi.spyOn(process.stdout, "write").mockImplementation(() => true);

      await command(sameVerdict, { ...lensEnv, EVAL_REVIEWER: "claude", EVAL_ENSEMBLE_LENSES: "design,testing", EVAL_LENS_MODEL: "lens-model", EVAL_LENS_MAX_TURNS: "30" }).run();

      expect(report().meta).toMatchObject({
        ensembleLenses: ["design", "testing"],
        lensModel: "lens-model",
        lensMaxTurns: 30,
        lensTemplateSha256: promptDigest.sha256(join(kitHome, "prompts", "lens.md")),
        lensPromptSha256: {
          design: promptDigest.sha256(join(kitHome, "prompts", "lenses", "design.md")),
          testing: promptDigest.sha256(join(kitHome, "prompts", "lenses", "testing.md")),
        },
      });
    });

    it("falls back to the reviewer's model and turn budget for the lens passes", async () => {
      vi.spyOn(process.stdout, "write").mockImplementation(() => true);

      await command(sameVerdict, { ...lensEnv, EVAL_REVIEWER: "claude", EVAL_ENSEMBLE_LENSES: "design" }).run();

      expect(report().meta).toMatchObject({ lensModel: "primary-model", lensMaxTurns: 50 });
    });

    it("records no lens meta when no lenses are configured", async () => {
      vi.spyOn(process.stdout, "write").mockImplementation(() => true);

      await command(sameVerdict, lensEnv).run();

      expect(report().meta).toMatchObject({ ensembleLenses: [] });
      for (const field of ["lensModel", "lensMaxTurns", "lensTemplateSha256", "lensPromptSha256"]) expect(Object.keys(report().meta)).not.toContain(field);
    });
  });

  it("runs only the repeat that EVAL_REPEAT_INDEX selects, and only the named cases", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const { run } = command(sameVerdict, { EVAL_REPEAT_INDEX: "1", EVAL_CASE_IDS: "case-b" });

    expect(await run()).toBe(0);

    expect(report().cases.map((entry) => `${entry.caseId}:${entry.run}`)).toEqual(["case-b:1"]);
  });

  it("exits 1 after writing a truncated report when the judge hits the Claude usage limit", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const { run } = command(usageLimit);

    expect(await run()).toBe(1);

    const written = report();
    expect(written.meta).toMatchObject({ truncated: true, stopReason: "usage-limit" });
    expect(written.cases).toHaveLength(1);
    expect(written.cases[0]).toMatchObject({ valid: false, usageLimit: { resetText: expect.any(String) } });
  });

  it("exits 1 when every run is invalid, as with a judge that never answers", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const { run } = command("not json");

    expect(await run()).toBe(1);

    const written = report();
    expect(written.invalidRuns).toBe(2);
    expect(written.cases.every((entry) => !entry.valid)).toBe(true);
    expect(written.meta.truncated).toBe(false);
  });

  it("records no judgement for a run the judge failure invalidated", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const { run } = command("not json");

    await run();

    expect(() => readFileSync(join(outDirectory(), "judgements.jsonl"), "utf8")).toThrow(/ENOENT/);
  });
});
