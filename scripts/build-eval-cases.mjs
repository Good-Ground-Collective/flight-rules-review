import { fileURLToPath } from "node:url";
import { ProcessEvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { CachedClonePlantedCaseBuilder } from "#src/eval/services/case-builder/planted-case-builder.js";
import { DirectoryCaseStore } from "#src/eval/services/case-store/case-store.js";

const flags = process.argv.slice(2).filter((argument) => argument.startsWith("--"));
const requested = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const record = flags.includes("--record");
const all = flags.includes("--all");

if (all === (requested.length > 0)) {
  console.error("usage: npm run eval:build -- <caseId...|--all> [--record]");
  process.exit(2);
}

const store = new DirectoryCaseStore({ directory: fileURLToPath(new URL("../eval/datasets/planted-bugs/cases", import.meta.url)) });
const builder = new CachedClonePlantedCaseBuilder({ store, cacheDir: new ProcessEvalEnvironment().evalInput().EVAL_CACHE_DIR });

for (const caseId of all ? store.ids() : requested) {
  const built = builder.build(caseId, { record });
  console.log(`${caseId} ${record ? "recorded" : "reproduced"} ${built.headSha} ${built.workspace}`);
}
