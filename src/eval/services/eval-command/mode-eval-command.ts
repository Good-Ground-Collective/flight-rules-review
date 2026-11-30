import { z } from "zod";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import type { EvalCommand } from "#src/eval/services/eval-command/eval-command.js";

const CommandSchema = z.custom<EvalCommand>((value) => typeof value === "object" && value !== null);

const EnvironmentModeEvalCommandPropsSchema = z.object({
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where `EVAL_MODE` comes from."),
  plan: CommandSchema.describe("Lists the shards of a sharded run."),
  run: CommandSchema.describe("Reviews the selected cases."),
  aggregate: CommandSchema.describe("Merges the shard reports."),
});
export type EnvironmentModeEvalCommandProps = z.input<typeof EnvironmentModeEvalCommandPropsSchema>;

/** Runs the command `EVAL_MODE` selects: `plan`, `run` (the default) or `aggregate`. */
export class EnvironmentModeEvalCommand implements EvalCommand {
  private readonly props: z.output<typeof EnvironmentModeEvalCommandPropsSchema>;

  constructor(props: EnvironmentModeEvalCommandProps) {
    this.props = EnvironmentModeEvalCommandPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    const { EVAL_MODE: mode } = this.props.environment.evalInput();
    if (mode === "plan") return this.props.plan.run();
    if (mode === "aggregate") return this.props.aggregate.run();

    return this.props.run.run();
  }
}
