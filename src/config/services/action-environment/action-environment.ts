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

/** The action environment backed by `process.env`. */
export class ProcessActionEnvironment implements ActionEnvironment {
  gatherInput(): GatherInput {
    return GatherInputSchema.parse(process.env);
  }

  postInput(): PostInput {
    return PostInputSchema.parse(process.env);
  }
}
