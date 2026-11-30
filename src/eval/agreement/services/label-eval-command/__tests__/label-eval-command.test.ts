import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvalInputSchema } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { LabelPairSchema, LabelPairWireSchema } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { JsonlFileMissingError } from "#src/eval/agreement/services/jsonl-file/jsonl-file-errors.js";
import { StdinLabelEvalCommand } from "#src/eval/agreement/services/label-eval-command/label-eval-command.js";

describe("StdinLabelEvalCommand", () => {
  let root: string;
  let stdout: string[];

  const labelsPath = () => join(root, "pairs.jsonl");
  const command = () => new StdinLabelEvalCommand({ environment: { evalInput: () => EvalInputSchema.parse({ EVAL_LABELS_PATH: labelsPath(), EVAL_VERDICTS_PATH: join(root, "never-read.jsonl") }) } });
  const pipe = (...answers: string[]) => vi.spyOn(process, "stdin", "get").mockReturnValue(Readable.from(answers.map((answer) => `${answer}\n`)) as unknown as typeof process.stdin);
  const saved = () => jsonlFile.read(labelsPath(), LabelPairSchema).map((pair) => [pair.pairId, pair.humanSame, pair.humanNote]);
  const seed = (...humanSame: Array<boolean | null>) =>
    jsonlFile.write(
      labelsPath(),
      humanSame.map((answer, index) => LabelPairWireSchema.parse(agreementFixtures.pair({ pairId: `p-${index}`, humanSame: answer }))),
    );

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "label-command-"));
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

  it("records y, n with a note and skip from piped answers, and asks again after an answer it cannot read", async () => {
    seed(null, null, null, null);
    pipe("y", "n only renames the helper", "skip", "maybe", "n");

    expect(await command().run()).toBe(0);

    expect(saved()).toEqual([
      ["p-0", true, ""],
      ["p-1", false, "only renames the helper"],
      ["p-2", null, ""],
      ["p-3", false, ""],
    ]);
    expect(stdout.join("")).toContain("Answer y, n or skip.");
    expect(stdout.join("")).toContain("Labelled 3 pairs this session; 1 still unlabelled");
  });

  it("shows each pending pair with the issue and the finding side by side and never an already labelled pair", async () => {
    seed(true, null);
    pipe("y");

    await command().run();

    const output = stdout.join("");
    expect(output).toContain("Pair 1 of 1 (p-1, case case-a)");
    expect(output).toMatch(/PLANTED ISSUE src\/a\.ts:10\s+\| REVIEW FINDING src\/a\.ts:10/);
    expect(output).not.toContain("p-0");
  });

  it("keeps the answers given so far when the input ends early", async () => {
    seed(null, null, null);
    pipe("y");

    await command().run();

    expect(saved()).toEqual([
      ["p-0", true, ""],
      ["p-1", null, ""],
      ["p-2", null, ""],
    ]);
    expect(stdout.join("")).toContain("Labelled 1 pairs this session; 2 still unlabelled");
  });

  it("leaves answers already in the file alone and fills only the gaps on a second session", async () => {
    seed(null, null);
    pipe("y", "skip");
    await command().run();

    pipe("n");
    await command().run();

    expect(saved()).toEqual([
      ["p-0", true, ""],
      ["p-1", false, ""],
    ]);
    expect(readFileSync(labelsPath(), "utf8").trimEnd().split("\n")).toHaveLength(2);
  });

  it("raises a named error when there is no labels file", async () => {
    pipe("y");

    await expect(command().run()).rejects.toThrow(JsonlFileMissingError);
  });
});
