import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { FileAgreeEvalCommand } from "#src/eval/agreement/services/agree-eval-command/agree-eval-command.js";
import { StdinLabelEvalCommand } from "#src/eval/agreement/services/label-eval-command/label-eval-command.js";
import { ClaudeRejudgeEvalCommand } from "#src/eval/agreement/services/rejudge-eval-command/rejudge-eval-command.js";
import { JudgementSampleEvalCommand } from "#src/eval/agreement/services/sample-eval-command/sample-eval-command.js";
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
    sample: new JudgementSampleEvalCommand({ environment }),
    label: new StdinLabelEvalCommand({ environment }),
    agree: new FileAgreeEvalCommand({ environment }),
    rejudge: new ClaudeRejudgeEvalCommand({ environment }),
  }).run(),
);
