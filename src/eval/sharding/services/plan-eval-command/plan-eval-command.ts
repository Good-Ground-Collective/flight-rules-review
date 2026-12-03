import { appendFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { SlugSchema } from "#src/config/schemas/eval-inputs/eval-input-schemas.js";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { DirectoryCaseStore } from "#src/eval/services/case-store/case-store.js";
import { UnknownCaseError } from "#src/eval/services/case-store/case-store-errors.js";
import type { EvalCommand } from "#src/eval/services/eval-command/eval-command.js";
import { ShardMatrixWireSchema } from "#src/eval/sharding/schemas/shard-matrix/shard-matrix-schema.js";
import { DuplicateCaseIdsError } from "#src/eval/sharding/services/plan-eval-command/plan-eval-command-errors.js";
import { shardPlanner } from "#src/eval/sharding/services/shard-planner/shard-planner.js";
import { NoCasesToPlanError } from "#src/eval/sharding/services/shard-planner/shard-planner-errors.js";

const DirectoryPlanEvalCommandPropsSchema = z.object({
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where the repeats, case selection, shard size and cost cap come from."),
});
export type DirectoryPlanEvalCommandProps = z.input<typeof DirectoryPlanEvalCommandPropsSchema>;

/**
 * Lists the cases in the cases folder, or the ones `EVAL_CASE_IDS` names (each must exist), applies the case limit and plans the shards. The step outputs `matrix` (the
 * shard list as JSON), `shard-count` and `max-parallel` are appended to the file named by `GITHUB_OUTPUT`, or printed
 * when there is none. A shard's job reviews at most `EVAL_SHARD_MAX_RUNS` sessions, so with lens passes it reviews that many divided by the passes each case gets, and never fewer than one case. An input the schema rejects, including `EVAL_PASSES` and `EVAL_ENSEMBLE_LENSES` that disagree, or a case id that is not a slug, fails the plan before any shard starts.
 */
export class DirectoryPlanEvalCommand implements EvalCommand {
  private readonly props: z.output<typeof DirectoryPlanEvalCommandPropsSchema>;

  constructor(props: DirectoryPlanEvalCommandProps) {
    this.props = DirectoryPlanEvalCommandPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    const input = this.props.environment.evalInput();
    const directory = resolve(input.EVAL_CASES_DIR);
    const available = existsSync(directory) ? new DirectoryCaseStore({ directory }).ids() : [];
    const selected = input.EVAL_CASE_IDS ?? available;
    const duplicates = [...new Set(selected.filter((caseId, index) => selected.indexOf(caseId) !== index))];
    if (duplicates.length > 0) throw new DuplicateCaseIdsError({ caseIds: duplicates });
    const unknown = selected.find((caseId) => !available.includes(caseId));
    if (unknown !== undefined) throw new UnknownCaseError({ caseId: unknown, directory });

    const caseIds = selected.slice(0, input.EVAL_CASE_LIMIT);
    if (caseIds.length === 0) throw new NoCasesToPlanError({ directory });
    z.array(SlugSchema).parse(caseIds);

    const plan = shardPlanner.plan({
      caseIds,
      repeats: input.EVAL_REPEATS,
      shardMaxRuns: Math.max(1, Math.floor(input.EVAL_SHARD_MAX_RUNS / input.EVAL_PASSES)),
      maxParallel: input.EVAL_MAX_PARALLEL,
      costCapUsd: input.EVAL_COST_CAP_USD,
    });
    const outputs = [
      `matrix=${JSON.stringify(ShardMatrixWireSchema.parse(plan))}`,
      `shard-count=${plan.shards.length}`,
      `max-parallel=${plan.maxParallel}`,
      "",
    ].join("\n");

    if (input.GITHUB_OUTPUT === undefined) process.stdout.write(outputs);
    else appendFileSync(input.GITHUB_OUTPUT, outputs);
    process.stdout.write(`Planned ${plan.shards.length} shards over ${caseIds.length} cases and ${input.EVAL_REPEATS} repeats, ${plan.maxParallel} at a time.\n`);
    return 0;
  }
}
