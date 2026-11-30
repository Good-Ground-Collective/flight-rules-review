import { z } from "zod";

const VerdictMissingErrorPropsSchema = z.object({ pairId: z.string(), path: z.string() });
export type VerdictMissingErrorProps = z.input<typeof VerdictMissingErrorPropsSchema>;

/** A labelled pair has no judge verdict in the sidecar file. */
export class VerdictMissingError extends Error {
  constructor(props: VerdictMissingErrorProps) {
    const { pairId, path } = VerdictMissingErrorPropsSchema.parse(props);
    super(`pair ${pairId} has no judge verdict in ${path}`);
    this.name = "VerdictMissingError";
  }
}

const MixedJudgesErrorPropsSchema = z.object({ judges: z.array(z.string()).min(2) });
export type MixedJudgesErrorProps = z.input<typeof MixedJudgesErrorPropsSchema>;

/** The labelled pairs were judged by more than one judge model or prompt, so one agreement figure would mean nothing. */
export class MixedJudgesError extends Error {
  constructor(props: MixedJudgesErrorProps) {
    const { judges } = MixedJudgesErrorPropsSchema.parse(props);
    super(`the verdicts come from ${judges.length} judges: ${judges.join("; ")}`);
    this.name = "MixedJudgesError";
  }
}
