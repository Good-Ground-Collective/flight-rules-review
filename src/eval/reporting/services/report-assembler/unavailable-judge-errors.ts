import { z } from "zod";

const JudgeUnavailableErrorPropsSchema = z.object({ issueId: z.string() });
export type JudgeUnavailableErrorProps = z.input<typeof JudgeUnavailableErrorPropsSchema>;

/** A report was being assembled from finished runs, and nothing there may judge a finding again. */
export class JudgeUnavailableError extends Error {
  constructor(props: JudgeUnavailableErrorProps) {
    const { issueId } = JudgeUnavailableErrorPropsSchema.parse(props);
    super(`issue ${issueId} cannot be judged while assembling a report from finished runs`);
    this.name = "JudgeUnavailableError";
  }
}
