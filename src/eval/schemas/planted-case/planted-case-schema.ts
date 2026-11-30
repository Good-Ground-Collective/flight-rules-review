import { EvalCaseSchema } from "@good-ground-collective/flight-rules/review/eval";
import { z } from "zod";

export const PLANTED_BUGS_DATASET = "planted-bugs-v1";

const PlantedSourceSchema = z
  .strictObject({
    commit_sha: z.string().regex(/^[0-9a-f]{40}$/).describe("The public commit C the bug is planted on; its first parent is the review base."),
    pull_number: z.number().int().positive().optional().describe("The pull request C was merged from, when it has one."),
    license: z.string().min(1).describe("The SPDX identifier of the source repository's license as of C."),
  })
  .transform(({ commit_sha, pull_number, license }) => ({ commitSha: commit_sha, pullNumber: pull_number, license }));

const PlantSchema = z.strictObject({
  patch: z
    .string()
    .regex(/^[^/\\]+$/, { message: "must be a bare file name in the case directory" })
    .refine((name) => name !== "." && name !== "..", { message: "must be a bare file name in the case directory" })
    .describe("The name of the patch file beside case.json; a bare file name, so it cannot leave the case directory."),
  classes: z.array(z.string().min(1)).min(1).describe("The bug classes the patch plants, such as `swallowed-error`."),
});

const PullSchema = z.strictObject({
  title: z.string().min(1).describe("The pull request title the reviewer is shown."),
  body: z.string().describe("The pull request body the reviewer is shown."),
});

/** A planted-bug case: the package's eval case plus what the builder needs to recreate its head commit. */
export const PlantedCaseSchema = z.strictObject({
  eval: EvalCaseSchema,
  source: PlantedSourceSchema,
  plant: PlantSchema,
  pull: PullSchema,
});
export type PlantedCase = z.output<typeof PlantedCaseSchema>;

/** The text of a `case.json` file, parsed as JSON and then as a planted case. */
export const PlantedCaseJsonSchema = z
  .string()
  .transform((text, context) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      context.issues.push({ code: "custom", message: "case.json is not valid JSON", input: text });
      return z.NEVER;
    }
  })
  .pipe(PlantedCaseSchema);
