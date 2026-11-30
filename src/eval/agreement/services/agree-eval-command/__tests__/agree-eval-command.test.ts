import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvalInputSchema } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { MixedJudgesError } from "#src/eval/agreement/schemas/judgement-record/judgement-record-errors.js";
import { LabelPairWireSchema } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";
import { PairVerdictWireSchema } from "#src/eval/agreement/schemas/pair-verdict/pair-verdict-schema.js";
import { VerdictMissingError } from "#src/eval/agreement/services/agree-eval-command/agree-eval-command-errors.js";
import { FileAgreeEvalCommand } from "#src/eval/agreement/services/agree-eval-command/agree-eval-command.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { NoRatedPairsError } from "#src/eval/agreement/services/judge-agreement/judge-agreement-errors.js";
import { UnlabelledPairsError } from "#src/eval/agreement/services/labelled-pairs/labelled-pairs-errors.js";

describe("FileAgreeEvalCommand", () => {
  let root: string;
  let stdout: string[];

  const entry = (index: number, humanSame: boolean | null, judgeSame: boolean, judge: { model?: string; sha?: string } = {}) => ({
    label: LabelPairWireSchema.parse(agreementFixtures.pair({ pairId: `p-${index}`, caseId: `case-${index}`, humanSame, humanNote: humanSame === judgeSame ? "" : "a note" })),
    verdict: PairVerdictWireSchema.parse({ pairId: `p-${index}`, judgeSame, judgeReason: "its reason", judgeModel: judge.model ?? "judge-model", judgePromptSha256: judge.sha ?? "f".repeat(64) }),
  });
  const files = (entries: Array<ReturnType<typeof entry>>, verdictEntries = entries) => {
    jsonlFile.write(join(root, "pairs.jsonl"), entries.map((each) => each.label));
    jsonlFile.write(join(root, "verdicts.jsonl"), verdictEntries.map((each) => each.verdict));
  };
  const command = (env: Record<string, string> = {}) =>
    new FileAgreeEvalCommand({
      environment: {
        evalInput: () => EvalInputSchema.parse({ EVAL_LABELS_PATH: join(root, "pairs.jsonl"), EVAL_VERDICTS_PATH: join(root, "verdicts.jsonl"), EVAL_AGREEMENT_PATH: join(root, "results", "agreement.json"), ...env }),
      },
    });
  const result = () => JSON.parse(readFileSync(join(root, "results", "agreement.json"), "utf8"));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "agree-command-"));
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

  it("exits 0 and writes the result with the judge model and prompt hash when agreement reaches the threshold", async () => {
    files(Array.from({ length: 10 }, (_pair, index) => entry(index, index % 2 === 0, index % 2 === 0)));

    expect(await command().run()).toBe(0);

    expect(result()).toMatchObject({
      judge_model: "judge-model",
      judge_prompt_sha256: "f".repeat(64),
      pairs: 10,
      agreed: 10,
      raw_agreement: 1,
      cohen_kappa: 1,
      threshold: 0.9,
      passed: true,
      confusion: { human_same_judge_same: 5, human_same_judge_different: 0, human_different_judge_same: 0, human_different_judge_different: 5 },
      disagreements: [],
    });
    expect(stdout.join("")).toContain("Raw agreement 10/10 = 1.000 (threshold 0.90): PASS");
  });

  it("exits 1 below 0.90, listing the disagreements and still writing the result", async () => {
    files(Array.from({ length: 10 }, (_pair, index) => entry(index, index % 2 === 0, index === 3 || index === 4 ? index % 2 !== 0 : index % 2 === 0)));

    expect(await command().run()).toBe(1);

    expect(result()).toMatchObject({ pairs: 10, agreed: 8, raw_agreement: 0.8, passed: false });
    expect(result().disagreements).toEqual([
      { pair_id: "p-3", case_id: "case-3", human_same: false, judge_same: true, human_note: "a note", judge_reason: "its reason" },
      { pair_id: "p-4", case_id: "case-4", human_same: true, judge_same: false, human_note: "a note", judge_reason: "its reason" },
    ]);
    expect(stdout.join("")).toContain("p-3 case case-3: human different, judge same (a note)");
    expect(stdout.join("")).toContain(": FAIL");
  });

  it("passes at exactly the threshold", async () => {
    files(Array.from({ length: 10 }, (_pair, index) => entry(index, true, index !== 0)));

    expect(await command().run()).toBe(0);
  });

  it("honours another threshold", async () => {
    files(Array.from({ length: 10 }, (_pair, index) => entry(index, true, index > 1)));

    expect(await command({ EVAL_AGREEMENT_THRESHOLD: "0.85" }).run()).toBe(1);
    expect(await command({ EVAL_AGREEMENT_THRESHOLD: "0.8" }).run()).toBe(0);
  });

  it("fails with a named error naming the unlabelled pairs and writes no result", async () => {
    files([entry(0, true, true), entry(1, null, true)]);

    await expect(command().run()).rejects.toThrow(UnlabelledPairsError);
    await expect(command().run()).rejects.toThrow(/1 pairs in .* are unlabelled: p-1/);
    expect(() => result()).toThrow();
  });

  it("fails when a labelled pair has no verdict in the sidecar", async () => {
    const entries = [entry(0, true, true), entry(1, false, false)];
    files(entries, [entries[0] as (typeof entries)[number]]);

    await expect(command().run()).rejects.toThrow(VerdictMissingError);
  });

  it("fails when the verdicts come from different judges", async () => {
    files([entry(0, true, true), entry(1, false, false, { model: "other-model" })]);

    await expect(command().run()).rejects.toThrow(MixedJudgesError);
  });

  it("fails with a named error when no pairs are labelled at all", async () => {
    files([]);

    await expect(command().run()).rejects.toThrow(NoRatedPairsError);
  });

  it("writes a null kappa when both the human and the judge said same for every pair", async () => {
    files([entry(0, true, true), entry(1, true, true)]);

    expect(await command().run()).toBe(0);

    expect(result().cohen_kappa).toBeNull();
  });
});
