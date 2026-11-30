import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const EvalReviewerSchema = z.enum(["claude", "oracle", "empty"]);

const BlankAsUnsetSchema = z
  .string()
  .optional()
  .transform((value): unknown => (value === undefined || value.trim() === "" ? undefined : value));

export const EvalInputSchema = z.object({
  EVAL_CACHE_DIR: z
    .string()
    .min(1)
    .default(() => join(tmpdir(), "flight-rules-review-eval"))
    .describe("Where evaluation clones and case workspaces live."),
  EVAL_CASES_DIR: z
    .string()
    .min(1)
    .default("eval/datasets/planted-bugs/cases")
    .describe("The folder holding one subfolder per planted case."),
  EVAL_CASE_LIMIT: BlankAsUnsetSchema.pipe(z.coerce.number().int().positive().max(500).optional()).describe("Reviews only the first N cases by id; every case when unset."),
  EVAL_REPEATS: z.coerce.number().int().positive().max(10).default(1).describe("How many times each case is reviewed."),
  EVAL_REPEAT_INDEX: BlankAsUnsetSchema.pipe(z.coerce.number().int().min(0).optional()).describe("Runs only this zero-based repeat, so a matrix job can own one repeat of each case."),
  EVAL_MODEL: z.string().min(1).default("claude-opus-5-5"),
  EVAL_MAX_TURNS: z.coerce.number().int().positive().default(100),
  EVAL_JUDGE_MODEL: z.string().min(1).default("claude-sonnet-5-5"),
  EVAL_LINE_WINDOW: z.coerce.number().int().min(0).default(3).describe("How many lines from an issue a finding may anchor and still be offered to the judge."),
  EVAL_REVIEWER: EvalReviewerSchema.default("claude").describe("Who reviews each case: Claude, or a stand-in that reports the planted issues (oracle) or nothing (empty)."),
  EVAL_OUT_DIR: z.string().min(1).default("eval/out").describe("Where the report, transcripts, context directories and judgements are written."),
  EVAL_COST_CAP_USD: BlankAsUnsetSchema.pipe(z.coerce.number().positive().optional()).describe("Stops the run, marked truncated, once the sessions and judge calls so far have cost this much. A session that timed out or ended with no result message reports no cost and is not counted."),
  EVAL_SESSION_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(1800).describe("Wall-clock limit for one review session."),
  EVAL_CLAUDE_BIN: z.string().min(1).default("claude").describe("The Claude Code executable."),
  EVAL_CONTEXT_PATH: z.string().min(1).default("CODE-REVIEW.md").describe("The repository's own review rules file, read at each case's base."),
  EVAL_MAX_CHANGED_LINES: z.coerce.number().int().positive().default(20000),
  KIT_HOME: z.string().min(1).default("dist").describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  PATH: z.string().optional().describe("Handed to the git commands the case builder runs so they find their helpers."),
  HOME: z.string().optional().describe("Handed to the git commands the case builder runs so they find their configuration."),
});
export type EvalInput = z.infer<typeof EvalInputSchema>;
