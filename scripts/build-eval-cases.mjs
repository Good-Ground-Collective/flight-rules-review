import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { CaseBuildUsageError } from "#src/eval/services/case-build-command/case-build-command-errors.js";
import { PlantedCaseBuildCommand } from "#src/eval/services/case-build-command/case-build-command.js";

try {
  const { EVAL_CASES_DIR } = new ProcessEvalEnvironment().evalInput();
  new PlantedCaseBuildCommand({
    casesDirectory: resolve(fileURLToPath(new URL("..", import.meta.url)), EVAL_CASES_DIR),
    report: (line) => console.log(line),
  }).run(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof CaseBuildUsageError)) throw error;
  console.error(error.message);
  process.exit(2);
}
