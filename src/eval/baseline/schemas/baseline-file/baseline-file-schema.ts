import { z } from "zod";
import type { Baseline } from "#src/eval/baseline/models/baseline/baseline.js";

const BaselineFileObjectSchema = z.object({
  meta: z.object({
    judge_model: z.string().min(1),
    judge_prompt_sha256: z.string().min(1),
    require_file_coverage: z
      .boolean()
      .default(false)
      .describe("Whether the baseline's runs required file coverage. A baseline recorded before the flag existed has no value, and those runs did not require it."),
  }),
  aggregate: z.record(z.string(), z.object({ cases: z.array(z.object({ case_id: z.string(), recall: z.object({ mean: z.number() }).optional() })) })),
  noise_floor: z.array(z.object({ dataset: z.string(), repeats: z.number().int().positive(), recall: z.object({ sd: z.number().optional() }) })),
});

/** The parts of a recorded `metrics.json` a comparison reads, mapped from its snake_case keys to a `Baseline`. */
export const BaselineFileSchema = BaselineFileObjectSchema.transform(
  (file): Baseline => ({
    judgeModel: file.meta.judge_model,
    judgePromptSha256: file.meta.judge_prompt_sha256,
    requireFileCoverage: file.meta.require_file_coverage,
    datasets: Object.fromEntries(
      Object.entries(file.aggregate).map(([dataset, aggregate]) => {
        const floor = file.noise_floor.find((entry) => entry.dataset === dataset);
        return [
          dataset,
          {
            caseRecalls: Object.fromEntries(aggregate.cases.flatMap((entry) => (entry.recall === undefined ? [] : [[entry.case_id, entry.recall.mean]]))),
            ...(floor?.recall.sd === undefined ? {} : { recallSd: floor.recall.sd }),
            ...(floor === undefined ? {} : { repeats: floor.repeats }),
          },
        ];
      }),
    ),
  }),
);
