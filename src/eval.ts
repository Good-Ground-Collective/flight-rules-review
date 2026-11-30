import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { DirectoryAggregateEvalCommand } from "#src/eval/reporting/services/aggregate-eval-command/aggregate-eval-command.js";
import { EnvironmentEvalCommand } from "#src/eval/services/eval-command/eval-command.js";
import { EnvironmentModeEvalCommand } from "#src/eval/services/eval-command/mode-eval-command.js";
import { DirectoryPlanEvalCommand } from "#src/eval/sharding/services/plan-eval-command/plan-eval-command.js";

const environment = new ProcessEvalEnvironment();

process.exit(
  await new EnvironmentModeEvalCommand({
    environment,
    plan: new DirectoryPlanEvalCommand({ environment }),
    run: new EnvironmentEvalCommand({ environment }),
    aggregate: new DirectoryAggregateEvalCommand({ environment }),
  }).run(),
);
