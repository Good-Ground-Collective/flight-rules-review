import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

export const EvalInputSchema = z.object({
  EVAL_CACHE_DIR: z
    .string()
    .min(1)
    .default(() => join(tmpdir(), "flight-rules-review-eval"))
    .describe("Where evaluation clones and case workspaces live."),
});
export type EvalInput = z.infer<typeof EvalInputSchema>;
