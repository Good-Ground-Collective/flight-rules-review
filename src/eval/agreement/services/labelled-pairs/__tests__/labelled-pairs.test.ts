import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { LabelPairWireSchema } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { labelledPairs } from "#src/eval/agreement/services/labelled-pairs/labelled-pairs.js";
import { UnlabelledPairsError } from "#src/eval/agreement/services/labelled-pairs/labelled-pairs-errors.js";

describe("FileLabelledPairs", () => {
  const root = mkdtempSync(join(tmpdir(), "labelled-pairs-"));

  const write = (name: string, humanSame: Array<boolean | null>) => {
    const path = join(root, name);
    jsonlFile.write(path, humanSame.map((answer, index) => LabelPairWireSchema.parse(agreementFixtures.pair({ pairId: `p-${index}`, humanSame: answer }))));
    return path;
  };

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("returns every pair with its answer when all are labelled", () => {
    const pairs = labelledPairs.load(write("complete.jsonl", [true, false]));

    expect(pairs.map((pair) => [pair.pairId, pair.humanSame])).toEqual([["p-0", true], ["p-1", false]]);
  });

  it("names every unlabelled pair", () => {
    const path = write("partial.jsonl", [true, null, false, null]);

    expect(() => labelledPairs.load(path)).toThrow(new UnlabelledPairsError({ path, pairIds: ["p-1", "p-3"] }));
  });
});
