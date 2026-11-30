import type { EvalIssue } from "@good-ground-collective/flight-rules/review/eval";
import { describe, expect, it } from "vitest";
import { evalCaseFixtures } from "#src/eval/__tests__/fixtures/eval-case-fixtures.js";
import { UnavailableJudge } from "#src/eval/reporting/services/report-assembler/unavailable-judge.js";
import { JudgeUnavailableError } from "#src/eval/reporting/services/report-assembler/unavailable-judge-errors.js";

describe("UnavailableJudge", () => {
  it("throws instead of giving a verdict", async () => {
    const issue = evalCaseFixtures.plantedCase().eval.issues[0] as EvalIssue;

    await expect(new UnavailableJudge().judge(issue)).rejects.toThrow(JudgeUnavailableError);
  });
});
