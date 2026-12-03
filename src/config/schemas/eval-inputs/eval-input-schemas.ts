import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { BooleanFlagSchema } from "#src/config/schemas/action-inputs/action-input-schemas.js";
import { BlankAsUnsetSchema } from "#src/config/schemas/blank-as-unset/blank-as-unset-schema.js";
import { LensListSchema } from "#src/config/schemas/lens-list/lens-list-schema.js";
import { ReviewLensSchema } from "#src/review/result/schemas/review-lens/review-lens-schema.js";

const EvalReviewerSchema = z.enum(["claude", "oracle", "empty"]);
const EvalModeSchema = z.enum(["plan", "run", "aggregate", "sample", "label", "agree", "rejudge"]);
export const SlugSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);

const EvalInputObjectSchema = z.object({
  EVAL_MODE: EvalModeSchema.default("run").describe("`run` reviews cases, `plan` lists the shards of a sharded run, `aggregate` merges the shard reports; `sample`, `label`, `agree` and `rejudge` check the judge against human labels."),
  EVAL_CACHE_DIR: z
    .string()
    .min(1)
    .default(() => join(tmpdir(), "flight-rules-review-eval"))
    .describe("Where evaluation clones and case workspaces live."),
  EVAL_CASES_DIR: BlankAsUnsetSchema.pipe(z.string().min(1).optional()).describe("The folder holding one subfolder per planted case; the cases of `EVAL_DATASET` when unset."),
  EVAL_DATASET: BlankAsUnsetSchema.pipe(SlugSchema.optional()).describe("The folder under `eval/datasets` whose cases are reviewed; `planted-bugs` when unset."),
  EVAL_CASE_IDS: BlankAsUnsetSchema.pipe(
    z
      .string()
      .transform((ids) => ids.split(",").map((id) => id.trim()))
      .pipe(z.array(SlugSchema).min(1))
      .optional(),
  ).describe("Comma-separated case ids; reviews exactly these, so a matrix job owns one chunk of the cases; `plan` shards only these, so a caller can select a subset."),
  EVAL_BASELINE_PATH: BlankAsUnsetSchema.pipe(z.string().min(1).optional()).describe("A recorded `metrics.json` that `aggregate` compares the run's recall with, on the same case ids; no comparison when unset."),
  EVAL_CASE_LIMIT: BlankAsUnsetSchema.pipe(
    z.coerce
      .number()
      .int()
      .min(0)
      .max(500)
      .transform((limit) => (limit === 0 ? undefined : limit))
      .optional(),
  ).describe("Reviews only the first N cases by id; every case when unset or 0."),
  EVAL_JUDGEMENTS_PATH: z.string().min(1).default("eval/out/judgements.jsonl").describe("The `judgements.jsonl` a run recorded; `sample` draws the pairs to label from it."),
  EVAL_LABELS_PATH: z.string().min(1).default("eval/labels/judge-pairs.v1.jsonl").describe("The pairs a human labels. They carry no judge verdicts, so labelling stays blind."),
  EVAL_VERDICTS_PATH: z.string().min(1).default("eval/labels/judge-verdicts.v1.jsonl").describe("The sidecar holding the judge's verdict for each sampled pair; only `agree` reads it."),
  EVAL_AGREEMENT_PATH: z.string().min(1).default("eval/results/judge-agreement.json").describe("Where `agree` writes its result."),
  EVAL_REJUDGE_PATH: z.string().min(1).default("eval/results/judge-rejudge.json").describe("Where `rejudge` writes its result."),
  EVAL_SAMPLE_SEED: z.coerce.number().int().min(0).default(1).describe("Seeds the draw, so the same judgements and seed give the same sample."),
  EVAL_SAMPLE_SIZE: z.coerce.number().int().min(2).max(500).default(40).describe("How many pairs `sample` draws, about half judged same and half judged different."),
  EVAL_MIN_HARD_PAIRS: z.coerce.number().int().min(0).default(8).describe("The fewest hard pairs in a sample: same path, within the line window, judged a different defect."),
  EVAL_AGREEMENT_THRESHOLD: z.coerce.number().min(0).max(1).default(0.9).describe("The raw agreement with the human labels below which `agree` and `rejudge` exit 1."),
  EVAL_REJUDGE_REPEATS: z.coerce.number().int().min(2).max(10).default(2).describe("How many times `rejudge` judges each pair, so it can measure how often the judge flips its own verdict."),
  EVAL_MAX_PARALLEL: z.coerce.number().int().min(1).max(4).default(1).describe("How many shard jobs run at once. Evals share one subscription, so the default is one."),
  EVAL_SHARD_MAX_RUNS: z.coerce.number().int().min(1).max(100).default(10).describe("The most case reviews one shard job performs; a repeat with more cases is split into chunks."),
  EVAL_EXPECTED_SHARDS: BlankAsUnsetSchema.pipe(z.coerce.number().int().min(1).max(256).optional()).describe("How many shard reports the plan produced; fewer found marks the merged report truncated."),
  EVAL_SHARDS_DIR: z.string().min(1).default("eval/shards").describe("The folder holding one downloaded `eval-report.json` per shard."),
  EVAL_REPEATS: z.coerce.number().int().positive().max(10).default(1).describe("How many times each case is reviewed."),
  EVAL_REPEAT_INDEX: BlankAsUnsetSchema.pipe(z.coerce.number().int().min(0).optional()).describe("Runs only this zero-based repeat, so a matrix job can own one repeat of each case."),
  EVAL_MODEL: BlankAsUnsetSchema.pipe(z.string().min(1).default("claude-opus-5-5")),
  EVAL_PASSES: BlankAsUnsetSchema.pipe(z.coerce.number().int().min(1).max(4).optional()).describe(
    "How many reviews each case gets in all: the primary pass, then the first passes-1 lenses in the order correctness, design, testing. Unset takes the count from `EVAL_ENSEMBLE_LENSES`; when both are set they must agree.",
  ),
  EVAL_ENSEMBLE_LENSES: LensListSchema.describe("The lens passes that follow the primary pass, in slot order, as the action's `ensemble-lenses` input names them; none when blank."),
  EVAL_LENS_MODEL: BlankAsUnsetSchema.pipe(z.string().min(1).optional()).describe("The model of every lens pass; `EVAL_MODEL` when unset."),
  EVAL_LENS_MAX_TURNS: BlankAsUnsetSchema.pipe(z.coerce.number().int().positive().optional()).describe("The turn budget of every lens pass; `EVAL_MAX_TURNS` when unset."),
  EVAL_REQUIRE_FILE_COVERAGE: BooleanFlagSchema.describe("Reviews ask for and enforce file coverage the way the action's `require-file-coverage` input does."),
  EVAL_MAX_TURNS: z.coerce.number().int().positive().default(100),
  EVAL_JUDGE_MODEL: BlankAsUnsetSchema.pipe(z.string().min(1).default("claude-sonnet-5-5")),
  EVAL_LINE_WINDOW: z.coerce.number().int().min(0).default(3).describe("How many lines from an issue a finding may anchor and still be offered to the judge."),
  EVAL_REVIEWER: EvalReviewerSchema.default("claude").describe("Who reviews each case: Claude, or a stand-in that reports the planted issues (oracle) or nothing (empty)."),
  EVAL_OUT_DIR: z.string().min(1).default("eval/out").describe("Where the report, transcripts, context directories and judgements are written."),
  EVAL_COST_CAP_USD: BlankAsUnsetSchema.pipe(z.coerce.number().positive().optional()).describe("Stops the run, marked truncated, once the sessions and judge calls so far have cost this much. A session that timed out or ended with no result message reports no cost and is not counted."),
  EVAL_SESSION_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(1800).describe("Wall-clock limit for one review session."),
  EVAL_CLAUDE_BIN: z.string().min(1).default("claude").describe("The Claude Code executable."),
  EVAL_CONTEXT_PATH: z.string().min(1).default("CODE-REVIEW.md").describe("The repository's own review rules file, read at each case's base."),
  EVAL_MAX_CHANGED_LINES: z.coerce.number().int().positive().default(20000).describe("A case whose recorded change touches more lines is reported as an invalid run instead of being reviewed."),
  KIT_HOME: z.string().min(1).default("dist").describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  PATH: z.string().optional().describe("Read only to hand to the case builder's `commit-tree`, so it finds its helpers; other child processes inherit it as usual."),
  HOME: z.string().optional().describe("Read only to hand to the case builder's `commit-tree`, so it finds its configuration; other child processes inherit it as usual."),
  GITHUB_OUTPUT: BlankAsUnsetSchema.pipe(z.string().min(1).optional()).describe("The file a `plan` run appends its step outputs to; they go to standard output when unset."),
  GITHUB_STEP_SUMMARY: BlankAsUnsetSchema.pipe(z.string().min(1).optional()).describe("The file an `aggregate` run appends its markdown summary to, besides writing it to the output folder."),
});

/**
 * The evaluation's environment inputs. The cases folder is resolved from the dataset when it is not given, and the lens passes
 * are resolved from `EVAL_PASSES` and `EVAL_ENSEMBLE_LENSES`: `EVAL_ENSEMBLE_LENSES` is then the lens list the run uses and
 * `EVAL_PASSES` the number of reviews each case gets in all.
 */
export const EvalInputSchema = EvalInputObjectSchema.transform((input, context) => {
  const named = input.EVAL_ENSEMBLE_LENSES;
  if (input.EVAL_PASSES !== undefined && named.length > 0 && input.EVAL_PASSES !== named.length + 1) {
    context.addIssue({
      code: "custom",
      path: ["EVAL_PASSES"],
      message: `EVAL_PASSES is ${input.EVAL_PASSES}, but EVAL_ENSEMBLE_LENSES names ${named.length} lens${named.length === 1 ? "" : "es"}, which make ${named.length + 1} passes; set one of them or make them agree`,
    });
    return z.NEVER;
  }

  const lenses = named.length > 0 ? named : ReviewLensSchema.options.slice(0, (input.EVAL_PASSES ?? 1) - 1);
  return {
    ...input,
    EVAL_PASSES: lenses.length + 1,
    EVAL_ENSEMBLE_LENSES: lenses,
    EVAL_CASES_DIR: input.EVAL_CASES_DIR ?? `eval/datasets/${input.EVAL_DATASET ?? "planted-bugs"}/cases`,
  };
});
export type EvalInput = z.output<typeof EvalInputSchema>;
