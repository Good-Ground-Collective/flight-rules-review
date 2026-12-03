import { z } from "zod";

/** A subset file such as `eval/subsets/prompt-check.json`, mapped from its snake_case keys: the dataset folder and the case ids a check reviews. */
export const CaseSubsetSchema = z
  .strictObject({ description: z.string(), dataset: z.string().min(1), case_ids: z.array(z.string().min(1)).min(1) })
  .transform(({ description, dataset, case_ids }) => ({ description, dataset, caseIds: case_ids }));
export type CaseSubset = z.output<typeof CaseSubsetSchema>;
