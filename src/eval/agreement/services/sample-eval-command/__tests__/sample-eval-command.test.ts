import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvalInputSchema } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { MixedJudgesError } from "#src/eval/agreement/services/agree-eval-command/agree-eval-command-errors.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { NotEnoughPairsError } from "#src/eval/agreement/services/pair-sampler/pair-sampler-errors.js";
import { JudgementSampleEvalCommand } from "#src/eval/agreement/services/sample-eval-command/sample-eval-command.js";
import { LabelsAlreadyExistError } from "#src/eval/agreement/services/sample-eval-command/sample-eval-command-errors.js";
import { JudgementLineWireSchema } from "#src/eval/schemas/judgement-line/judgement-line-schema.js";

describe("JudgementSampleEvalCommand", () => {
  let root: string;
  let stdout: string[];

  const command = (env: Record<string, string> = {}) =>
    new JudgementSampleEvalCommand({
      environment: {
        evalInput: () =>
          EvalInputSchema.parse({
            EVAL_JUDGEMENTS_PATH: join(root, "judgements.jsonl"),
            EVAL_LABELS_PATH: join(root, "labels", "pairs.jsonl"),
            EVAL_VERDICTS_PATH: join(root, "labels", "verdicts.jsonl"),
            ...env,
          }),
      },
    });
  const lines = (name: string) =>
    readFileSync(join(root, "labels", name), "utf8")
      .trimEnd()
      .split("\n")
      .map((line) => JSON.parse(line));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "sample-command-"));
    stdout = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout.push(String(chunk));
      return true;
    });
    jsonlFile.write(
      join(root, "judgements.jsonl"),
      agreementFixtures.corpus(30).map((record) => JudgementLineWireSchema.parse(record)),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("writes 40 unlabelled pairs to the labels file with no verdicts and the verdicts to the sidecar", async () => {
    expect(await command().run()).toBe(0);

    const labels = lines("pairs.jsonl");
    const verdicts = lines("verdicts.jsonl");
    expect(labels).toHaveLength(40);
    expect(labels.every((label) => label.human_same === null && label.human_note === "")).toBe(true);
    expect(Object.keys(labels[0])).toEqual(["pair_id", "dataset", "case_id", "issue", "finding", "human_same", "human_note"]);
    expect(readFileSync(join(root, "labels", "pairs.jsonl"), "utf8")).not.toMatch(/judge_|"same"|"reason"/);
    expect(verdicts.map((verdict) => verdict.pair_id)).toEqual(labels.map((label) => label.pair_id));
    expect(verdicts[0]).toMatchObject({ judge_model: "judge-model", judge_prompt_sha256: "a".repeat(64) });
    expect(verdicts.filter((verdict) => verdict.judge_same)).toHaveLength(20);
  });

  it("draws the same sample for the same seed", async () => {
    await command({ EVAL_SAMPLE_SEED: "9" }).run();
    const first = lines("pairs.jsonl");
    rmSync(join(root, "labels"), { recursive: true });

    await command({ EVAL_SAMPLE_SEED: "9" }).run();

    expect(lines("pairs.jsonl")).toEqual(first);
  });

  it("reports the sample's shape", async () => {
    await command().run();

    expect(stdout.join("")).toContain("Sampled 40 pairs (20 judged same, 20 judged different,");
    expect(stdout.join("")).toContain("from 30 cases");
  });

  it("refuses to overwrite a labels file", async () => {
    await command().run();

    await expect(command().run()).rejects.toThrow(LabelsAlreadyExistError);
  });

  it("raises the sampler's error when the judgements hold too few pairs", async () => {
    await expect(command({ EVAL_SAMPLE_SIZE: "400" }).run()).rejects.toThrow(NotEnoughPairsError);
  });

  it("throws before writing any file when the judgements come from more than one judge", async () => {
    jsonlFile.write(
      join(root, "judgements.jsonl"),
      [...agreementFixtures.corpus(30), ...agreementFixtures.corpus(1).map((record) => ({ ...record, judgeModel: "newer-model" }))].map((record) => JudgementLineWireSchema.parse(record)),
    );

    await expect(command().run()).rejects.toThrow(MixedJudgesError);
    await expect(command().run()).rejects.toThrow(/judge-model \(prompt sha256 a{64}\); newer-model/);

    expect(existsSync(join(root, "labels", "pairs.jsonl"))).toBe(false);
    expect(existsSync(join(root, "labels", "verdicts.jsonl"))).toBe(false);
  });
});
