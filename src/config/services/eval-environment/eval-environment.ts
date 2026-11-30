import { EvalInputSchema, type EvalInput } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";

/** Typed access to the environment variables the offline evaluation reads. */
export interface EvalEnvironment {
  evalInput(): EvalInput;
}

/** The evaluation environment backed by `process.env`. */
export class ProcessEvalEnvironment implements EvalEnvironment {
  evalInput(): EvalInput {
    return EvalInputSchema.parse(process.env);
  }
}
