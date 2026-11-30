import { MixedJudgesError } from "#src/eval/agreement/services/identity/judge-identity-errors.js";

/** A judge as a verdict records it: the model and the sha256 of the judge prompt it ran with. */
export interface JudgeIdentified {
  judgeModel: string;
  judgePromptSha256: string;
}

/** Tells which judge produced a set of recorded verdicts, so agreement is only ever measured for one judge. */
export interface JudgeIdentity {
  /** Returns the one judge behind every verdict, or an empty identity for no verdicts. Throws `MixedJudgesError` when the verdicts come from more than one judge model or prompt. */
  sole(verdicts: readonly JudgeIdentified[]): JudgeIdentified;
}

export class RecordedJudgeIdentity implements JudgeIdentity {
  sole(verdicts: readonly JudgeIdentified[]): JudgeIdentified {
    const judges = [...new Set(verdicts.map(({ judgeModel, judgePromptSha256 }) => `${judgeModel} (prompt sha256 ${judgePromptSha256})`))];
    if (judges.length > 1) throw new MixedJudgesError({ judges });

    const [first] = verdicts;
    return { judgeModel: first?.judgeModel ?? "", judgePromptSha256: first?.judgePromptSha256 ?? "" };
  }
}

export const judgeIdentity: JudgeIdentity = new RecordedJudgeIdentity();
