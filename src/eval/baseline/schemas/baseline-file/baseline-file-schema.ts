import { z } from "zod";
import type { Baseline } from "#src/eval/baseline/models/baseline/baseline.js";
import { jsonTextSchema } from "#src/eval/schemas/json-text/json-text-schema.js";

const BaselineFileObjectSchema = z.object({
  meta: z.object({
    judge_model: z.string().min(1),
    judge_prompt_sha256: z.string().min(1),
    require_file_coverage: z
      .boolean()
      .default(false)
      .describe("Whether the baseline's runs required file coverage. A baseline recorded before the flag existed has no value, and those runs did not require it."),
    lens_model: z.string().optional().describe("The model of the baseline's lens passes. Absent for a baseline recorded without lens passes."),
    lens_max_turns: z.number().int().positive().optional().describe("The turn budget of the baseline's lens passes. Absent for a baseline recorded without lens passes."),
    lens_template_sha256: z
      .string()
      .optional()
      .describe("The sha256 of the baseline's shared lens template `prompts/lens.md`. Absent for a baseline recorded without lens passes or before the hashes were."),
    lens_prompt_sha256: z
      .record(z.string(), z.string())
      .optional()
      .describe("Lens name to the sha256 of its addendum `prompts/lenses/<lens>.md` in the baseline's runs. Absent for a baseline recorded without lens passes or before the hashes were."),
    ensemble_lenses: z
      .array(z.string())
      .default([])
      .describe("The lens passes the baseline's reviews got after their primary pass. A baseline recorded before lens passes existed has no value, and those runs had a single pass."),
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
    ensembleLenses: file.meta.ensemble_lenses,
    ...(file.meta.lens_model === undefined ? {} : { lensModel: file.meta.lens_model }),
    ...(file.meta.lens_max_turns === undefined ? {} : { lensMaxTurns: file.meta.lens_max_turns }),
    ...(file.meta.lens_template_sha256 === undefined ? {} : { lensTemplateSha256: file.meta.lens_template_sha256 }),
    ...(file.meta.lens_prompt_sha256 === undefined ? {} : { lensPromptSha256: file.meta.lens_prompt_sha256 }),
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

/** The text of a recorded `metrics.json` file, parsed as JSON and then as a baseline. */
export const BaselineJsonSchema = jsonTextSchema("baseline file").pipe(BaselineFileSchema);
