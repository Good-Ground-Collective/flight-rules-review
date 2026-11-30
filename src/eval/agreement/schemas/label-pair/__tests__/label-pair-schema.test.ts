import { describe, expect, it } from "vitest";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { LabelPairSchema, LabelPairWireSchema } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";

describe("label pair schemas", () => {
  it("writes a line with exactly pair_id, dataset, case_id, issue, finding, human_same and human_note", () => {
    const line = LabelPairWireSchema.parse(agreementFixtures.pair());

    expect(Object.keys(line)).toEqual(["pair_id", "dataset", "case_id", "issue", "finding", "human_same", "human_note"]);
    expect(line.human_same).toBeNull();
    expect(Object.keys(line.issue)).toEqual(["id", "path", "line", "description"]);
    expect(Object.keys(line.finding)).toEqual(["path", "line", "subject", "discussion", "details"]);
  });

  it("keeps the start lines of the issue and the finding when they have them", () => {
    const line = LabelPairWireSchema.parse(agreementFixtures.pair({ issue: { id: "i", path: "p", startLine: 2, line: 4, description: "d" } }));

    expect(line.issue).toMatchObject({ start_line: 2, line: 4 });
  });

  it("reads back the pair it wrote, answered or not", () => {
    for (const humanSame of [null, true, false]) {
      const pair = agreementFixtures.pair({ humanSame, humanNote: "a note" });

      expect(LabelPairSchema.parse(JSON.stringify(LabelPairWireSchema.parse(pair)))).toEqual(pair);
    }
  });

  it("rejects a line whose human_same is not null or a boolean", () => {
    const line = { ...LabelPairWireSchema.parse(agreementFixtures.pair()), human_same: "yes" };

    expect(LabelPairSchema.safeParse(JSON.stringify(line)).success).toBe(false);
  });
});
