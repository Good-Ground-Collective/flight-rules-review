import type { EvalIssue, Judge, JudgeVerdict } from "@good-ground-collective/flight-rules/review/eval";
import { JudgeUnavailableError } from "#src/eval/reporting/services/report-assembler/unavailable-judge-errors.js";

/** The judge of a scorer that only aggregates scores already given: any attempt to judge is a bug, never a verdict. */
export class UnavailableJudge implements Judge {
  async judge(issue: EvalIssue): Promise<JudgeVerdict> {
    throw new JudgeUnavailableError({ issueId: issue.id });
  }
}
