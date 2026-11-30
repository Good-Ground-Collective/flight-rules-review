import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { EnvironmentEvalCommand } from "#src/eval/services/eval-command/eval-command.js";

process.exit(await new EnvironmentEvalCommand({ environment: new ProcessEvalEnvironment() }).run());
