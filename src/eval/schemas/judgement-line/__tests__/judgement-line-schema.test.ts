import { describe, expect, it } from "vitest";
import { JudgementLineWireSchema } from "#src/eval/schemas/judgement-line/judgement-line-schema.js";

describe("JudgementLineWireSchema", () => {
  it("maps a verdict to the snake_case keys of a judgements.jsonl line", () => {
    const line = JudgementLineWireSchema.parse({
      issueId: "i",
      issuePath: "src/a.ts",
      issueLine: 3,
      findingPath: "src/b.ts",
      findingLine: 4,
      findingSubject: "s",
      same: true,
      reason: "r",
    });

    expect(Object.keys(line)).toEqual(["issue_id", "issue_path", "issue_line", "finding_path", "finding_line", "finding_subject", "same", "reason"]);
    expect(line).toMatchObject({ issue_id: "i", finding_line: 4, same: true });
  });
});
