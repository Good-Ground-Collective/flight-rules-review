import { fileURLToPath } from "node:url";
import { CaseBuildUsageError } from "#src/eval/services/case-build-command/case-build-command-errors.js";
import { PlantedCaseBuildCommand } from "#src/eval/services/case-build-command/case-build-command.js";

try {
  new PlantedCaseBuildCommand({
    casesDirectory: fileURLToPath(new URL("../eval/datasets/planted-bugs/cases", import.meta.url)),
    report: (line) => console.log(line),
  }).run(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof CaseBuildUsageError)) throw error;
  console.error(error.message);
  process.exit(2);
}
