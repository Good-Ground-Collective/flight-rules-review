import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { EvalIssue, JudgeVerdict } from "@good-ground-collective/flight-rules/review/eval";
import type { NewFinding } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import { JudgementLineWireSchema } from "#src/eval/schemas/judgement-line/judgement-line-schema.js";
import type { CostedJudge } from "#src/eval/services/judge/costed-judge.js";

const RecordingJudgePropsSchema = z.object({
  judge: z.custom<CostedJudge>((value) => typeof value === "object" && value !== null).describe("The judge whose verdicts are kept."),
  file: z.string().min(1).describe("The JSON Lines file every verdict is appended to."),
});
export type RecordingJudgeProps = z.input<typeof RecordingJudgePropsSchema>;

/** Passes each judgement through to another judge and appends the verdict to `judgements.jsonl` so a score can be audited. */
export class RecordingJudge implements CostedJudge {
  private readonly props: z.output<typeof RecordingJudgePropsSchema>;

  constructor(props: RecordingJudgeProps) {
    this.props = RecordingJudgePropsSchema.parse(props);
  }

  spentUsd(): number {
    return this.props.judge.spentUsd();
  }

  async judge(issue: EvalIssue, finding: NewFinding): Promise<JudgeVerdict> {
    const verdict = await this.props.judge.judge(issue, finding);

    mkdirSync(dirname(this.props.file), { recursive: true });
    const line = JudgementLineWireSchema.parse({
      issueId: issue.id,
      issuePath: issue.path,
      issueLine: issue.line,
      findingPath: finding.path,
      findingLine: finding.line,
      findingSubject: finding.subject,
      same: verdict.same,
      reason: verdict.reason,
    });
    appendFileSync(this.props.file, `${JSON.stringify(line)}\n`);
    return verdict;
  }
}
