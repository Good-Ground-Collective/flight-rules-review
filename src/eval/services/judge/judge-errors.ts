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
