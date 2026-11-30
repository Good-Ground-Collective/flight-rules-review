import { z } from "zod";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import type { EvalCommand } from "#src/eval/services/eval-command/eval-command.js";

const CommandSchema = z.custom<EvalCommand>((value) => typeof value === "object" && value !== null);

const EnvironmentModeEvalCommandPropsSchema = z.object({
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where `EVAL_MODE` comes from."),
  plan: CommandSchema.describe("Lists the shards of a sharded run."),
  run: CommandSchema.describe("Reviews the selected cases."),
  aggregate: CommandSchema.describe("Merges the shard reports."),
  sample: CommandSchema.describe("Draws the judge pairs a human labels."),
  label: CommandSchema.describe("Records a human's answers for the sampled pairs."),
  agree: CommandSchema.describe("Measures the judge's agreement with the human labels."),
  rejudge: CommandSchema.describe("Runs the current judge over the labelled pairs."),
});
export type EnvironmentModeEvalCommandProps = z.input<typeof EnvironmentModeEvalCommandPropsSchema>;

/** Runs the command `EVAL_MODE` selects: `run` (the default), `plan`, `aggregate`, or one of the judge-agreement commands `sample`, `label`, `agree` and `rejudge`. */
export class EnvironmentModeEvalCommand implements EvalCommand {
  private readonly props: z.output<typeof EnvironmentModeEvalCommandPropsSchema>;

  constructor(props: EnvironmentModeEvalCommandProps) {
    this.props = EnvironmentModeEvalCommandPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    const { EVAL_MODE: mode } = this.props.environment.evalInput();
    if (mode === "plan") return this.props.plan.run();
    if (mode === "aggregate") return this.props.aggregate.run();
    if (mode === "sample") return this.props.sample.run();
    if (mode === "label") return this.props.label.run();
    if (mode === "agree") return this.props.agree.run();
    if (mode === "rejudge") return this.props.rejudge.run();

    return this.props.run.run();
  }
}
