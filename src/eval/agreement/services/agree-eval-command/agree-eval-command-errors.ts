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
