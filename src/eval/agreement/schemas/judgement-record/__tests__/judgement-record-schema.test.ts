import { describe, expect, it } from "vitest";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { JudgementRecordSchema } from "#src/eval/agreement/schemas/judgement-record/judgement-record-schema.js";
import { JudgementLineWireSchema } from "#src/eval/schemas/judgement-line/judgement-line-schema.js";

describe("JudgementRecordSchema", () => {
  it("reads back the judgements.jsonl line the recording judge writes", () => {
    const record = agreementFixtures.record({ run: 2, issueStartLine: 8, findingStartLine: 9, same: false });

    const line = JSON.stringify(JudgementLineWireSchema.parse(record));

    expect(JudgementRecordSchema.parse(line)).toEqual(record);
  });

  it("rejects a line from before the lines carried the case and the full text", () => {
    const oldLine = JSON.stringify({ issue_id: "i", issue_path: "a", issue_line: 1, finding_path: "a", finding_line: 1, finding_subject: "s", same: true, reason: "r" });

    expect(JudgementRecordSchema.safeParse(oldLine).success).toBe(false);
  });
});
