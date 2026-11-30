import { z } from "zod";

const LabelsAlreadyExistErrorPropsSchema = z.object({ path: z.string() });
export type LabelsAlreadyExistErrorProps = z.input<typeof LabelsAlreadyExistErrorPropsSchema>;

/** Sampling would overwrite a labels file, and with it the human's answers. */
export class LabelsAlreadyExistError extends Error {
  constructor(props: LabelsAlreadyExistErrorProps) {
    const { path } = LabelsAlreadyExistErrorPropsSchema.parse(props);
    super(`${path} already exists; remove it to draw a new sample, which discards its labels`);
    this.name = "LabelsAlreadyExistError";
  }
}
