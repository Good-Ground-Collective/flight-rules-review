import { z } from "zod";

const InvalidGatherStateErrorPropsSchema = z.object({ file: z.string(), detail: z.string() });
export type InvalidGatherStateErrorProps = z.input<typeof InvalidGatherStateErrorPropsSchema>;

/** The state file the gather step left behind does not have the shape the post step expects. */
export class InvalidGatherStateError extends Error {
  readonly file: string;

  constructor(props: InvalidGatherStateErrorProps) {
    const { file, detail } = InvalidGatherStateErrorPropsSchema.parse(props);
    super(`gather state ${file} is invalid: ${detail}`);
    this.name = "InvalidGatherStateError";
    this.file = file;
  }
}
