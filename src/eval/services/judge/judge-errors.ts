import { z } from "zod";
import { UsageLimitSchema, type UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";

const JudgeFailedErrorPropsSchema = z.object({ issueId: z.string(), detail: z.string() });
export type JudgeFailedErrorProps = z.input<typeof JudgeFailedErrorPropsSchema>;

/** The judge produced no usable verdict, which is never the same as a verdict of "different". */
export class JudgeFailedError extends Error {
  constructor(props: JudgeFailedErrorProps) {
    const { issueId, detail } = JudgeFailedErrorPropsSchema.parse(props);
    super(`the judge gave no verdict for issue ${issueId}: ${detail}`);
    this.name = "JudgeFailedError";
  }
}

const JudgeUsageLimitErrorPropsSchema = z.object({ issueId: z.string(), usageLimit: UsageLimitSchema });
export type JudgeUsageLimitErrorProps = z.input<typeof JudgeUsageLimitErrorPropsSchema>;

/** Claude refused the judge call because the subscription's usage limit was reached. */
export class JudgeUsageLimitError extends Error {
  readonly usageLimit: UsageLimit;

  constructor(props: JudgeUsageLimitErrorProps) {
    const { issueId, usageLimit } = JudgeUsageLimitErrorPropsSchema.parse(props);
    super(`the judge hit the Claude usage limit while judging issue ${issueId}`);
    this.name = "JudgeUsageLimitError";
    this.usageLimit = usageLimit;
  }
}

const JudgementCaseMissingErrorPropsSchema = z.object({ issueId: z.string() });
export type JudgementCaseMissingErrorProps = z.input<typeof JudgementCaseMissingErrorPropsSchema>;

/** A verdict was about to be recorded before any case was entered, so it could not be filed under a case. */
export class JudgementCaseMissingError extends Error {
  constructor(props: JudgementCaseMissingErrorProps) {
    const { issueId } = JudgementCaseMissingErrorPropsSchema.parse(props);
    super(`the verdict for issue ${issueId} has no case: enterCase was not called before judging`);
    this.name = "JudgementCaseMissingError";
  }
}
