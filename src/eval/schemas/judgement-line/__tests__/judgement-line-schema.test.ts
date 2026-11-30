import { describe, expect, it } from "vitest";
import { JudgementLineWireSchema } from "#src/eval/schemas/judgement-line/judgement-line-schema.js";

describe("JudgementLineWireSchema", () => {
  const verdict = {
    dataset: "planted-bugs-v1",
    caseId: "case-a",
    run: 1,
    issueId: "i",
    issuePath: "src/a.ts",
    issueLine: 3,
    issueDescription: "d",
    findingPath: "src/b.ts",
    findingLine: 4,
    findingSubject: "s",
    findingDiscussion: "disc",
    findingDetails: "det",
    same: true,
    reason: "r",
    judgeModel: "jm",
    judgePromptSha256: "abc",
  };

  it("maps a verdict to the snake_case keys of a judgements.jsonl line", () => {
    const line = JudgementLineWireSchema.parse(verdict);

    expect(Object.keys(line)).toEqual([
      "dataset",
      "case_id",
      "run",
      "issue_id",
      "issue_path",
      "issue_line",
      "issue_description",
      "finding_path",
      "finding_line",
      "finding_subject",
      "finding_discussion",
      "finding_details",
      "same",
      "reason",
      "judge_model",
      "judge_prompt_sha256",
    ]);
    expect(line).toMatchObject({ case_id: "case-a", finding_line: 4, same: true, judge_model: "jm" });
  });

  it("keeps the start lines only when the issue or finding has one", () => {
    const line = JudgementLineWireSchema.parse({ ...verdict, issueStartLine: 1, findingStartLine: 2 });

    expect(line).toMatchObject({ issue_start_line: 1, finding_start_line: 2 });
  });
});
