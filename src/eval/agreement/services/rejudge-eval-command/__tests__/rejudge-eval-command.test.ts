import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvalInputSchema } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import { FakeClaudeBinary } from "#src/eval/__tests__/fixtures/fake-claude-binary.js";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { LabelPairWireSchema } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { UnlabelledPairsError } from "#src/eval/agreement/services/labelled-pairs/labelled-pairs-errors.js";
import { ClaudeRejudgeEvalCommand } from "#src/eval/agreement/services/rejudge-eval-command/rejudge-eval-command.js";
import { JudgeFailedError } from "#src/eval/services/judge/judge-errors.js";
import { promptDigest } from "#src/eval/services/prompt-digest/prompt-digest.js";

describe("ClaudeRejudgeEvalCommand", () => {
  const fake = new FakeClaudeBinary();
  const kitHome = fileURLToPath(new URL("../../../../../../", import.meta.url));
  let root: string;
  let stdout: string[];

  const envelope = (same: boolean) => JSON.stringify({ type: "result", subtype: "success", total_cost_usd: 0.01, structured_output: { same, reason: same ? "same defect" : "different defect" } });
  const labelled = (...humanSame: Array<boolean | null>) =>
    jsonlFile.write(
      join(root, "pairs.jsonl"),
      humanSame.map((answer, index) =>
        LabelPairWireSchema.parse(agreementFixtures.pair({ pairId: `p-${index}`, caseId: `case-${index}`, humanSame: answer, finding: { ...agreementFixtures.pair().finding, subject: `Subject ${index}` } })),
      ),
    );
  const command = (claudeBin: string, env: Record<string, string> = {}) =>
    new ClaudeRejudgeEvalCommand({
      environment: {
        evalInput: () => EvalInputSchema.parse({ EVAL_LABELS_PATH: join(root, "pairs.jsonl"), EVAL_REJUDGE_PATH: join(root, "results", "rejudge.json"), EVAL_CLAUDE_BIN: claudeBin, EVAL_JUDGE_MODEL: "rejudge-model", KIT_HOME: kitHome, ...env }),
      },
    });
  const result = () => JSON.parse(readFileSync(join(root, "results", "rejudge.json"), "utf8"));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "rejudge-command-"));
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

  afterAll(() => {
    fake.dispose();
  });

  it("judges every labelled pair on each repeat and reports agreement, kappa and the self-flip rate", async () => {
    labelled(true, true, false, false);
    const claudeBin = fake.install({ stdout: envelope(true), sequence: [envelope(true), envelope(true), envelope(true), envelope(false), envelope(false), envelope(false), envelope(true), envelope(true)] });

    const exitCode = await command(claudeBin).run();

    expect(exitCode).toBe(1);
    expect(result()).toMatchObject({
      judge_model: "rejudge-model",
      judge_prompt_sha256: promptDigest.sha256(join(kitHome, "prompts", "judge.md")),
      pairs: 4,
      repeats: 2,
      agreed: 3,
      raw_agreement: 0.75,
      passed: false,
      self_flip_rate: 0.25,
      flipped_pair_ids: ["p-1"],
      confusion: { human_same_judge_same: 2, human_same_judge_different: 0, human_different_judge_same: 1, human_different_judge_different: 1 },
    });
    expect(result().disagreements).toEqual([{ pair_id: "p-3", case_id: "case-3", human_same: false, judge_same: true, human_note: "", judge_reason: "same defect" }]);
    expect(stdout.join("")).toContain("Self-flip rate 0.250: 1 of 4 pairs got different verdicts across 2 repeats");
  });

  it("exits 0 when the current judge matches the human labels on every pair and never flips", async () => {
    labelled(true, false);
    const claudeBin = fake.install({ stdout: envelope(true), sequence: [envelope(true), envelope(true), envelope(false), envelope(false)] });

    expect(await command(claudeBin).run()).toBe(0);

    expect(result()).toMatchObject({ raw_agreement: 1, cohen_kappa: 1, passed: true, self_flip_rate: 0, flipped_pair_ids: [], disagreements: [] });
  });

  it("runs the configured judge model on the labelled issue and finding, with no tools", async () => {
    labelled(true);
    const claudeBin = fake.install({ stdout: envelope(true) });

    await command(claudeBin, { EVAL_REJUDGE_REPEATS: "3" }).run();

    const args = fake.args(claudeBin);
    expect(args[args.indexOf("--model") + 1]).toBe("rejudge-model");
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(fake.stdin(claudeBin)).toContain("readAsPerson swallows every error.");
    expect(fake.stdin(claudeBin)).toContain("Subject 0");
    expect(result().repeats).toBe(3);
  });

  it("refuses to rejudge a file with unlabelled pairs, before calling Claude", async () => {
    labelled(true, null);
    const claudeBin = fake.install({ stdout: envelope(true) });

    await expect(command(claudeBin).run()).rejects.toThrow(UnlabelledPairsError);
    expect(() => fake.args(claudeBin)).toThrow();
  });

  it("raises the judge's named error and writes no result when a call returns no verdict", async () => {
    labelled(true);
    const claudeBin = fake.install({ stdout: JSON.stringify({ type: "result", subtype: "error_max_turns" }) });

    await expect(command(claudeBin).run()).rejects.toThrow(JudgeFailedError);
    expect(existsSync(join(root, "results", "rejudge.json"))).toBe(false);
  });
});
