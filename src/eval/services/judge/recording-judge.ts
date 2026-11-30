import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { EvalIssue, JudgeVerdict } from "@good-ground-collective/flight-rules/review/eval";
import type { NewFinding } from "@good-ground-collective/flight-rules/review";
import { z } from "zod";
import { JudgementLineWireSchema } from "#src/eval/schemas/judgement-line/judgement-line-schema.js";
import type { CaseFilingJudge, JudgementCase } from "#src/eval/services/judge/case-filing-judge.js";
import type { CostedJudge } from "#src/eval/services/judge/costed-judge.js";
import { JudgementCaseMissingError } from "#src/eval/services/judge/judge-errors.js";

const RecordingJudgePropsSchema = z.object({
  judge: z.custom<CostedJudge>((value) => typeof value === "object" && value !== null).describe("The judge whose verdicts are kept."),
  file: z.string().min(1).describe("The JSON Lines file every verdict is appended to."),
  judgeModel: z.string().min(1).describe("The model the wrapped judge runs, recorded on every line."),
  judgePromptSha256: z.string().min(1).describe("The sha256 of the judge prompt the wrapped judge uses, recorded on every line."),
});
export type RecordingJudgeProps = z.input<typeof RecordingJudgePropsSchema>;

/**
 * Passes each judgement through to another judge and keeps the verdicts in `judgements.jsonl` so a score can be audited
 * and a sample of its pairs can be labelled by a human. Each line carries the case and repeat, the full issue and finding,
 * and the judge that decided. A case's lines are appended only when `commitCase` confirms the run was scored, so a run
 * invalidated by a judge failure leaves no verdicts behind.
 */
export class RecordingJudge implements CaseFilingJudge {
  private readonly props: z.output<typeof RecordingJudgePropsSchema>;
  private current: JudgementCase | undefined;
  private pending: string[] = [];

  constructor(props: RecordingJudgeProps) {
    this.props = RecordingJudgePropsSchema.parse(props);
  }

  enterCase(origin: JudgementCase): void {
    this.current = origin;
    this.pending = [];
  }

  commitCase(): void {
    if (this.pending.length === 0) return;

    mkdirSync(dirname(this.props.file), { recursive: true });
    appendFileSync(this.props.file, this.pending.join(""));
    this.pending = [];
  }

  spentUsd(): number {
    return this.props.judge.spentUsd();
  }

  async judge(issue: EvalIssue, finding: NewFinding): Promise<JudgeVerdict> {
    if (this.current === undefined) throw new JudgementCaseMissingError({ issueId: issue.id });

    const verdict = await this.props.judge.judge(issue, finding);

    const line = JudgementLineWireSchema.parse({
      ...this.current,
      issueId: issue.id,
      issuePath: issue.path,
      issueStartLine: issue.start_line,
      issueLine: issue.line,
      issueDescription: issue.description,
      findingPath: finding.path,
      findingStartLine: finding.start_line,
      findingLine: finding.line,
      findingSubject: finding.subject,
      findingDiscussion: finding.discussion,
      findingDetails: finding.details,
      same: verdict.same,
      reason: verdict.reason,
      judgeModel: this.props.judgeModel,
      judgePromptSha256: this.props.judgePromptSha256,
    });
    this.pending.push(`${JSON.stringify(line)}\n`);
    return verdict;
  }
}
