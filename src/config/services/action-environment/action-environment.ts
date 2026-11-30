import { z } from "zod";
import {
  GatherInputSchema,
  PostInputSchema,
  type GatherInput,
  type PostInput,
} from "#src/config/schemas/action-inputs/action-input-schemas.js";

/** Typed access to the environment variables that `action.yml` passes to each step. */
export interface ActionEnvironment {
  gatherInput(): GatherInput;
  postInput(): PostInput;
}

const ProcessActionEnvironmentPropsSchema = z.object({
  env: z
    .record(z.string(), z.string().optional())
    .default(() => process.env)
    .describe("The variables to read; defaults to the process environment."),
});
export type ProcessActionEnvironmentProps = z.input<typeof ProcessActionEnvironmentPropsSchema>;

/** The action environment backed by `process.env`, or by an injected record. */
export class ProcessActionEnvironment implements ActionEnvironment {
  private readonly props: z.output<typeof ProcessActionEnvironmentPropsSchema>;

  constructor(props: ProcessActionEnvironmentProps = {}) {
    this.props = ProcessActionEnvironmentPropsSchema.parse(props);
  }

  gatherInput(): GatherInput {
    return GatherInputSchema.parse(this.props.env);
  }

  postInput(): PostInput {
    return PostInputSchema.parse(this.props.env);
  }
}
