import { z } from "zod";

/** Agreement was asked for over no pairs, where a rate is meaningless. */
export class NoRatedPairsError extends Error {
  constructor() {
    super("agreement needs at least one pair that both the human and the judge decided");
    this.name = "NoRatedPairsError";
  }
}

const MixedJudgesErrorPropsSchema = z.object({ judges: z.array(z.string()).min(2) });
export type MixedJudgesErrorProps = z.input<typeof MixedJudgesErrorPropsSchema>;

/** The pairs were judged by more than one judge model or prompt, so one agreement figure would mean nothing. */
export class MixedJudgesError extends Error {
  constructor(props: MixedJudgesErrorProps) {
    const { judges } = MixedJudgesErrorPropsSchema.parse(props);
    super(`the verdicts come from ${judges.length} judges: ${judges.join("; ")}`);
    this.name = "MixedJudgesError";
  }
}
