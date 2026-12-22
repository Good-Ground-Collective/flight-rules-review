import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);
import {
  GitChangeHistory,
  LocalWorkspaceGit,
  PassSettingsSchema,
  ReviewerContextFiles,
  WorkspaceHeadMismatchError,
  checksFile,
  headPaths,
  reviewPassPlanner,
  reviewerPrompt
} from "./chunks/chunk-C63RCYFO.mjs";
import {
  ensembleReview,
  reviewValidator,
  usageLimitDetector
} from "./chunks/chunk-5YNHL7X3.mjs";
import {
  BlankAsUnsetSchema,
  BooleanFlagSchema,
  FileReviewPolicy,
  LensListSchema,
  ReviewLensSchema,
  ZodError,
  decisionAuthority,
  external_exports,
  reviewContract,
  strictMode
} from "./chunks/chunk-VK2UB7LG.mjs";

// src/config/schemas/eval-inputs/eval-input-schemas.ts
import { tmpdir } from "node:os";
import { join } from "node:path";
var EvalReviewerSchema = external_exports.enum(["claude", "oracle", "empty"]);
var EvalModeSchema = external_exports.enum(["plan", "run", "aggregate", "sample", "label", "agree", "rejudge"]);
var SlugSchema = external_exports.string().regex(/^[a-z0-9][a-z0-9-]*$/);
var EvalInputObjectSchema = external_exports.object({
  EVAL_MODE: EvalModeSchema.default("run").describe("`run` reviews cases, `plan` lists the shards of a sharded run, `aggregate` merges the shard reports; `sample`, `label`, `agree` and `rejudge` check the judge against human labels."),
  EVAL_CACHE_DIR: external_exports.string().min(1).default(() => join(tmpdir(), "flight-rules-review-eval")).describe("Where evaluation clones and case workspaces live."),
  EVAL_CASES_DIR: BlankAsUnsetSchema.pipe(external_exports.string().min(1).optional()).describe("The folder holding one subfolder per planted case; the cases of `EVAL_DATASET` when unset."),
  EVAL_DATASET: BlankAsUnsetSchema.pipe(SlugSchema.optional()).describe("The folder under `eval/datasets` whose cases are reviewed; `planted-bugs` when unset."),
  EVAL_CASE_IDS: BlankAsUnsetSchema.pipe(
    external_exports.string().transform((ids) => ids.split(",").map((id) => id.trim())).pipe(external_exports.array(SlugSchema).min(1)).optional()
  ).describe("Comma-separated case ids; reviews exactly these, so a matrix job owns one chunk of the cases; `plan` shards only these, so a caller can select a subset."),
  EVAL_BASELINE_PATH: BlankAsUnsetSchema.pipe(external_exports.string().min(1).optional()).describe("A recorded `metrics.json` that `aggregate` compares the run's recall with, on the same case ids; no comparison when unset."),
  EVAL_CASE_LIMIT: BlankAsUnsetSchema.pipe(
    external_exports.coerce.number().int().min(0).max(500).transform((limit) => limit === 0 ? void 0 : limit).optional()
  ).describe("Reviews only the first N cases by id; every case when unset or 0."),
  EVAL_JUDGEMENTS_PATH: external_exports.string().min(1).default("eval/out/judgements.jsonl").describe("The `judgements.jsonl` a run recorded; `sample` draws the pairs to label from it."),
  EVAL_LABELS_PATH: external_exports.string().min(1).default("eval/labels/judge-pairs.v1.jsonl").describe("The pairs a human labels. They carry no judge verdicts, so labelling stays blind."),
  EVAL_VERDICTS_PATH: external_exports.string().min(1).default("eval/labels/judge-verdicts.v1.jsonl").describe("The sidecar holding the judge's verdict for each sampled pair; only `agree` reads it."),
  EVAL_AGREEMENT_PATH: external_exports.string().min(1).default("eval/results/judge-agreement.json").describe("Where `agree` writes its result."),
  EVAL_REJUDGE_PATH: external_exports.string().min(1).default("eval/results/judge-rejudge.json").describe("Where `rejudge` writes its result."),
  EVAL_SAMPLE_SEED: external_exports.coerce.number().int().min(0).default(1).describe("Seeds the draw, so the same judgements and seed give the same sample."),
  EVAL_SAMPLE_SIZE: external_exports.coerce.number().int().min(2).max(500).default(40).describe("How many pairs `sample` draws, about half judged same and half judged different."),
  EVAL_MIN_HARD_PAIRS: external_exports.coerce.number().int().min(0).default(8).describe("The fewest hard pairs in a sample: same path, within the line window, judged a different defect."),
  EVAL_AGREEMENT_THRESHOLD: external_exports.coerce.number().min(0).max(1).default(0.9).describe("The raw agreement with the human labels below which `agree` and `rejudge` exit 1."),
  EVAL_REJUDGE_REPEATS: external_exports.coerce.number().int().min(2).max(10).default(2).describe("How many times `rejudge` judges each pair, so it can measure how often the judge flips its own verdict."),
  EVAL_MAX_PARALLEL: external_exports.coerce.number().int().min(1).max(4).default(1).describe("How many shard jobs run at once. Evals share one subscription, so the default is one."),
  EVAL_SHARD_MAX_RUNS: external_exports.coerce.number().int().min(1).max(100).default(10).describe("The most case reviews one shard job performs; a repeat with more cases is split into chunks."),
  EVAL_EXPECTED_SHARDS: BlankAsUnsetSchema.pipe(external_exports.coerce.number().int().min(1).max(256).optional()).describe("How many shard reports the plan produced; fewer found marks the merged report truncated."),
  EVAL_SHARDS_DIR: external_exports.string().min(1).default("eval/shards").describe("The folder holding one downloaded `eval-report.json` per shard."),
  EVAL_REPEATS: external_exports.coerce.number().int().positive().max(10).default(1).describe("How many times each case is reviewed."),
  EVAL_REPEAT_INDEX: BlankAsUnsetSchema.pipe(external_exports.coerce.number().int().min(0).optional()).describe("Runs only this zero-based repeat, so a matrix job can own one repeat of each case."),
  EVAL_MODEL: BlankAsUnsetSchema.pipe(external_exports.string().min(1).default("claude-opus-5-5")),
  EVAL_PASSES: BlankAsUnsetSchema.pipe(external_exports.coerce.number().int().min(1).max(4).optional()).describe(
    "How many reviews each case gets in all: the primary pass, then the first passes-1 lenses in the order correctness, design, testing. Unset takes the count from `EVAL_ENSEMBLE_LENSES`; when both are set they must agree."
  ),
  EVAL_ENSEMBLE_LENSES: LensListSchema.describe("The lens passes that follow the primary pass, in slot order, as the action's `ensemble-lenses` input names them; none when blank."),
  EVAL_LENS_MODEL: BlankAsUnsetSchema.pipe(external_exports.string().min(1).optional()).describe("The model of every lens pass; `EVAL_MODEL` when unset."),
  EVAL_LENS_MAX_TURNS: BlankAsUnsetSchema.pipe(external_exports.coerce.number().int().positive().optional()).describe("The turn budget of every lens pass; `EVAL_MAX_TURNS` when unset."),
  EVAL_REQUIRE_FILE_COVERAGE: BooleanFlagSchema.describe("Reviews ask for and enforce file coverage the way the action's `require-file-coverage` input does."),
  EVAL_MAX_TURNS: external_exports.coerce.number().int().positive().default(100),
  EVAL_JUDGE_MODEL: BlankAsUnsetSchema.pipe(external_exports.string().min(1).default("claude-sonnet-5-5")),
  EVAL_LINE_WINDOW: external_exports.coerce.number().int().min(0).default(3).describe("How many lines from an issue a finding may anchor and still be offered to the judge."),
  EVAL_REVIEWER: EvalReviewerSchema.default("claude").describe("Who reviews each case: Claude, or a stand-in that reports the planted issues (oracle) or nothing (empty)."),
  EVAL_OUT_DIR: external_exports.string().min(1).default("eval/out").describe("Where the report, transcripts, context directories and judgements are written."),
  EVAL_COST_CAP_USD: BlankAsUnsetSchema.pipe(external_exports.coerce.number().positive().optional()).describe("Stops the run, marked truncated, once the sessions and judge calls so far have cost this much. A session that timed out or ended with no result message reports no cost and is not counted."),
  EVAL_SESSION_TIMEOUT_SECONDS: external_exports.coerce.number().int().positive().default(1800).describe("Wall-clock limit for one review session."),
  EVAL_CLAUDE_BIN: external_exports.string().min(1).default("claude").describe("The Claude Code executable."),
  EVAL_CONTEXT_PATH: external_exports.string().min(1).default("CODE-REVIEW.md").describe("The repository's own review rules file, read at each case's base."),
  EVAL_MAX_CHANGED_LINES: external_exports.coerce.number().int().positive().default(2e4).describe("A case whose recorded change touches more lines is reported as an invalid run instead of being reviewed."),
  KIT_HOME: external_exports.string().min(1).default("dist").describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  PATH: external_exports.string().optional().describe("Read only to hand to the case builder's `commit-tree`, so it finds its helpers; other child processes inherit it as usual."),
  HOME: external_exports.string().optional().describe("Read only to hand to the case builder's `commit-tree`, so it finds its configuration; other child processes inherit it as usual."),
  GITHUB_OUTPUT: BlankAsUnsetSchema.pipe(external_exports.string().min(1).optional()).describe("The file a `plan` run appends its step outputs to; they go to standard output when unset."),
  GITHUB_STEP_SUMMARY: BlankAsUnsetSchema.pipe(external_exports.string().min(1).optional()).describe("The file an `aggregate` run appends its markdown summary to, besides writing it to the output folder.")
});
var EvalInputSchema = EvalInputObjectSchema.transform((input, context) => {
  const named = input.EVAL_ENSEMBLE_LENSES;
  if (input.EVAL_PASSES !== void 0 && named.length > 0 && input.EVAL_PASSES !== named.length + 1) {
    context.addIssue({
      code: "custom",
      path: ["EVAL_PASSES"],
      message: `EVAL_PASSES is ${input.EVAL_PASSES}, but EVAL_ENSEMBLE_LENSES names ${named.length} lens${named.length === 1 ? "" : "es"}, which make ${named.length + 1} passes; set one of them or make them agree`
    });
    return external_exports.NEVER;
  }
  const lenses = named.length > 0 ? named : ReviewLensSchema.options.slice(0, (input.EVAL_PASSES ?? 1) - 1);
  return {
    ...input,
    EVAL_PASSES: lenses.length + 1,
    EVAL_ENSEMBLE_LENSES: lenses,
    EVAL_CASES_DIR: input.EVAL_CASES_DIR ?? `eval/datasets/${input.EVAL_DATASET ?? "planted-bugs"}/cases`
  };
});

// src/config/services/eval-environment/eval-environment.ts
var ProcessEvalEnvironment = class {
  evalInput() {
    return EvalInputSchema.parse(process.env);
  }
};

// src/eval/agreement/services/agree-eval-command/agree-eval-command.ts
import { resolve } from "node:path";

// src/eval/agreement/schemas/confusion/confusion-schema.ts
var ConfusionObjectSchema = external_exports.object({ sameSame: external_exports.number(), sameDifferent: external_exports.number(), differentSame: external_exports.number(), differentDifferent: external_exports.number() });
var ConfusionWireSchema = ConfusionObjectSchema.transform((confusion) => ({
  human_same_judge_same: confusion.sameSame,
  human_same_judge_different: confusion.sameDifferent,
  human_different_judge_same: confusion.differentSame,
  human_different_judge_different: confusion.differentDifferent
}));

// src/eval/agreement/schemas/disagreement/disagreement-schema.ts
var DisagreementObjectSchema = external_exports.object({
  pairId: external_exports.string(),
  caseId: external_exports.string(),
  humanSame: external_exports.boolean(),
  judgeSame: external_exports.boolean(),
  humanNote: external_exports.string(),
  judgeReason: external_exports.string().optional()
});
var DisagreementWireSchema = DisagreementObjectSchema.transform((disagreement) => ({
  pair_id: disagreement.pairId,
  case_id: disagreement.caseId,
  human_same: disagreement.humanSame,
  judge_same: disagreement.judgeSame,
  human_note: disagreement.humanNote,
  ...disagreement.judgeReason === void 0 ? {} : { judge_reason: disagreement.judgeReason }
}));

// src/eval/agreement/schemas/agreement-result/agreement-result-schema.ts
var AgreementResultObjectSchema = external_exports.object({
  judgeModel: external_exports.string(),
  judgePromptSha256: external_exports.string(),
  pairs: external_exports.number().int(),
  agreed: external_exports.number().int(),
  rawAgreement: external_exports.number(),
  kappa: external_exports.number().optional().describe("Written as `cohen_kappa: null` when kappa is undefined."),
  threshold: external_exports.number(),
  passed: external_exports.boolean(),
  confusion: ConfusionObjectSchema,
  disagreements: external_exports.array(DisagreementObjectSchema)
});
var AgreementResultWireSchema = AgreementResultObjectSchema.transform((result) => ({
  judge_model: result.judgeModel,
  judge_prompt_sha256: result.judgePromptSha256,
  pairs: result.pairs,
  agreed: result.agreed,
  raw_agreement: result.rawAgreement,
  cohen_kappa: result.kappa ?? null,
  threshold: result.threshold,
  passed: result.passed,
  confusion: ConfusionWireSchema.parse(result.confusion),
  disagreements: result.disagreements.map((disagreement) => DisagreementWireSchema.parse(disagreement))
}));

// src/eval/agreement/schemas/json-line/json-line-schema.ts
var JsonLineSchema = external_exports.string().transform((text, context) => {
  try {
    return JSON.parse(text);
  } catch {
    context.issues.push({ code: "custom", message: "the line is not JSON", input: text });
    return external_exports.NEVER;
  }
});

// src/eval/agreement/schemas/pair-verdict/pair-verdict-schema.ts
var PairVerdictObjectSchema = external_exports.object({
  pairId: external_exports.string(),
  judgeSame: external_exports.boolean(),
  judgeReason: external_exports.string(),
  judgeModel: external_exports.string(),
  judgePromptSha256: external_exports.string()
});
var PairVerdictWireSchema = PairVerdictObjectSchema.transform((verdict) => ({
  pair_id: verdict.pairId,
  judge_same: verdict.judgeSame,
  judge_reason: verdict.judgeReason,
  judge_model: verdict.judgeModel,
  judge_prompt_sha256: verdict.judgePromptSha256
}));
var PairVerdictSchema = JsonLineSchema.pipe(
  external_exports.object({
    pair_id: external_exports.string(),
    judge_same: external_exports.boolean(),
    judge_reason: external_exports.string(),
    judge_model: external_exports.string(),
    judge_prompt_sha256: external_exports.string()
  }).transform(
    (line) => ({
      pairId: line.pair_id,
      judgeSame: line.judge_same,
      judgeReason: line.judge_reason,
      judgeModel: line.judge_model,
      judgePromptSha256: line.judge_prompt_sha256
    })
  )
);

// src/eval/agreement/services/agree-eval-command/agree-eval-command-errors.ts
var VerdictMissingErrorPropsSchema = external_exports.object({ pairId: external_exports.string(), path: external_exports.string() });
var VerdictMissingError = class extends Error {
  constructor(props) {
    const { pairId, path } = VerdictMissingErrorPropsSchema.parse(props);
    super(`pair ${pairId} has no judge verdict in ${path}`);
    this.name = "VerdictMissingError";
  }
};

// src/eval/agreement/services/identity/judge-identity-errors.ts
var MixedJudgesErrorPropsSchema = external_exports.object({ judges: external_exports.array(external_exports.string()).min(2) });
var MixedJudgesError = class extends Error {
  constructor(props) {
    const { judges } = MixedJudgesErrorPropsSchema.parse(props);
    super(`the verdicts come from ${judges.length} judges: ${judges.join("; ")}`);
    this.name = "MixedJudgesError";
  }
};

// src/eval/agreement/services/identity/judge-identity.ts
var RecordedJudgeIdentity = class {
  sole(verdicts) {
    const judges = [...new Set(verdicts.map(({ judgeModel, judgePromptSha256 }) => `${judgeModel} (prompt sha256 ${judgePromptSha256})`))];
    if (judges.length > 1) throw new MixedJudgesError({ judges });
    const [first] = verdicts;
    return { judgeModel: first?.judgeModel ?? "", judgePromptSha256: first?.judgePromptSha256 ?? "" };
  }
};
var judgeIdentity = new RecordedJudgeIdentity();

// src/eval/agreement/services/jsonl-file/jsonl-file.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// src/eval/agreement/services/jsonl-file/jsonl-file-errors.ts
var JsonlFileMissingErrorPropsSchema = external_exports.object({ path: external_exports.string() });
var JsonlFileMissingError = class extends Error {
  constructor(props) {
    const { path } = JsonlFileMissingErrorPropsSchema.parse(props);
    super(`${path} does not exist`);
    this.name = "JsonlFileMissingError";
  }
};
var JsonlLineInvalidErrorPropsSchema = external_exports.object({ path: external_exports.string(), lineNumber: external_exports.number().int().positive(), detail: external_exports.string() });
var JsonlLineInvalidError = class extends Error {
  constructor(props) {
    const { path, lineNumber, detail } = JsonlLineInvalidErrorPropsSchema.parse(props);
    super(`${path} line ${lineNumber} is invalid: ${detail}`);
    this.name = "JsonlLineInvalidError";
  }
};

// src/eval/agreement/services/jsonl-file/jsonl-file.ts
var FsJsonlFile = class {
  read(path, schema) {
    if (!existsSync(path)) throw new JsonlFileMissingError({ path });
    const lines = readFileSync(path, "utf8").split("\n");
    return lines.flatMap((line, index) => {
      if (line.trim() === "") return [];
      const parsed = schema.safeParse(line);
      if (!parsed.success) throw new JsonlLineInvalidError({ path, lineNumber: index + 1, detail: parsed.error.issues.map((issue) => issue.message).join("; ") });
      return [parsed.data];
    });
  }
  write(path, rows) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, rows.map((row) => `${JSON.stringify(row)}
`).join(""));
  }
};
var jsonlFile = new FsJsonlFile();

// src/eval/agreement/services/judge-agreement/agreement-publisher.ts
import { mkdirSync as mkdirSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { dirname as dirname2 } from "node:path";

// src/eval/agreement/services/agreement-report/agreement-report.ts
var TextAgreementReport = class {
  render(details) {
    const { measure, threshold } = details;
    const { confusion } = measure;
    const kappa = measure.kappa === void 0 ? "undefined (chance explains complete agreement)" : measure.kappa.toFixed(3);
    const verdict = measure.rawAgreement >= threshold ? "PASS" : "FAIL";
    return [
      `Judge ${details.judgeModel} (prompt sha256 ${details.judgePromptSha256})`,
      `Raw agreement ${measure.agreed}/${measure.pairs} = ${measure.rawAgreement.toFixed(3)} (threshold ${threshold.toFixed(2)}): ${verdict}`,
      `Cohen's kappa ${kappa}`,
      "Confusion matrix (rows: human, columns: judge)",
      "              judge same  judge different",
      `human same    ${String(confusion.sameSame).padStart(10)}  ${String(confusion.sameDifferent).padStart(15)}`,
      `human diff    ${String(confusion.differentSame).padStart(10)}  ${String(confusion.differentDifferent).padStart(15)}`,
      this.disagreements(details.disagreements),
      ...details.notes ?? [],
      `Result: ${details.resultPath}`,
      ""
    ].join("\n");
  }
  disagreements(disagreements) {
    if (disagreements.length === 0) return "No disagreements.";
    const lines = disagreements.map((entry) => {
      const note = entry.humanNote === "" ? "" : ` (${entry.humanNote})`;
      return `  ${entry.pairId} case ${entry.caseId}: human ${entry.humanSame ? "same" : "different"}, judge ${entry.judgeSame ? "same" : "different"}${note}`;
    });
    return `Disagreements:
${lines.join("\n")}`;
  }
};
var agreementReport = new TextAgreementReport();

// src/eval/agreement/services/judge-agreement/judge-agreement-errors.ts
var NoRatedPairsError = class extends Error {
  constructor() {
    super("agreement needs at least one pair that both the human and the judge decided");
    this.name = "NoRatedPairsError";
  }
};

// src/eval/agreement/services/judge-agreement/judge-agreement.ts
var CohenJudgeAgreement = class {
  measure(pairs) {
    if (pairs.length === 0) throw new NoRatedPairsError();
    const confusion = {
      sameSame: pairs.filter((pair) => pair.humanSame && pair.judgeSame).length,
      sameDifferent: pairs.filter((pair) => pair.humanSame && !pair.judgeSame).length,
      differentSame: pairs.filter((pair) => !pair.humanSame && pair.judgeSame).length,
      differentDifferent: pairs.filter((pair) => !pair.humanSame && !pair.judgeSame).length
    };
    const total = pairs.length;
    const agreed = confusion.sameSame + confusion.differentDifferent;
    const humanSame = confusion.sameSame + confusion.sameDifferent;
    const judgeSame = confusion.sameSame + confusion.differentSame;
    const chancePairs = humanSame * judgeSame + (total - humanSame) * (total - judgeSame);
    const rawAgreement = agreed / total;
    return {
      pairs: total,
      agreed,
      rawAgreement,
      kappa: chancePairs === total * total ? void 0 : (rawAgreement - chancePairs / (total * total)) / (1 - chancePairs / (total * total)),
      confusion,
      disagreements: pairs.filter((pair) => pair.humanSame !== pair.judgeSame)
    };
  }
};
var judgeAgreement = new CohenJudgeAgreement();

// src/eval/agreement/services/judge-agreement/agreement-publisher.ts
var FileAgreementPublisher = class {
  publish(publication) {
    const { judgeModel, judgePromptSha256, threshold, disagreements, resultPath } = publication;
    const measure = judgeAgreement.measure(publication.ratings);
    const { pairs, agreed, rawAgreement, kappa, confusion } = measure;
    const result = publication.resultSchema.parse({ ...publication.extraFields, judgeModel, judgePromptSha256, pairs, agreed, rawAgreement, kappa, threshold, passed: rawAgreement >= threshold, confusion, disagreements });
    mkdirSync2(dirname2(resultPath), { recursive: true });
    writeFileSync2(resultPath, `${JSON.stringify(result, null, 2)}
`);
    process.stdout.write(agreementReport.render({ judgeModel, judgePromptSha256, measure, threshold, disagreements, notes: publication.notes, resultPath }));
    return rawAgreement >= threshold ? 0 : 1;
  }
};
var agreementPublisher = new FileAgreementPublisher();

// src/eval/agreement/schemas/label-pair/label-pair-schema.ts
var LabelPairObjectSchema = external_exports.object({
  pairId: external_exports.string(),
  dataset: external_exports.string(),
  caseId: external_exports.string(),
  issue: external_exports.object({
    id: external_exports.string(),
    path: external_exports.string(),
    startLine: external_exports.number().optional(),
    line: external_exports.number(),
    description: external_exports.string()
  }),
  finding: external_exports.object({
    path: external_exports.string(),
    startLine: external_exports.number().optional(),
    line: external_exports.number(),
    subject: external_exports.string(),
    discussion: external_exports.string(),
    details: external_exports.string()
  }),
  humanSame: external_exports.boolean().nullable().describe("`null` until the human answers."),
  humanNote: external_exports.string()
});
var LabelPairWireSchema = LabelPairObjectSchema.transform((pair) => ({
  pair_id: pair.pairId,
  dataset: pair.dataset,
  case_id: pair.caseId,
  issue: {
    id: pair.issue.id,
    path: pair.issue.path,
    ...pair.issue.startLine === void 0 ? {} : { start_line: pair.issue.startLine },
    line: pair.issue.line,
    description: pair.issue.description
  },
  finding: {
    path: pair.finding.path,
    ...pair.finding.startLine === void 0 ? {} : { start_line: pair.finding.startLine },
    line: pair.finding.line,
    subject: pair.finding.subject,
    discussion: pair.finding.discussion,
    details: pair.finding.details
  },
  human_same: pair.humanSame,
  human_note: pair.humanNote
}));
var LabelPairSchema = JsonLineSchema.pipe(
  external_exports.object({
    pair_id: external_exports.string(),
    dataset: external_exports.string(),
    case_id: external_exports.string(),
    issue: external_exports.object({
      id: external_exports.string(),
      path: external_exports.string(),
      start_line: external_exports.number().optional(),
      line: external_exports.number(),
      description: external_exports.string()
    }),
    finding: external_exports.object({
      path: external_exports.string(),
      start_line: external_exports.number().optional(),
      line: external_exports.number(),
      subject: external_exports.string(),
      discussion: external_exports.string(),
      details: external_exports.string()
    }),
    human_same: external_exports.boolean().nullable(),
    human_note: external_exports.string()
  }).transform(
    (line) => ({
      pairId: line.pair_id,
      dataset: line.dataset,
      caseId: line.case_id,
      issue: { id: line.issue.id, path: line.issue.path, startLine: line.issue.start_line, line: line.issue.line, description: line.issue.description },
      finding: {
        path: line.finding.path,
        startLine: line.finding.start_line,
        line: line.finding.line,
        subject: line.finding.subject,
        discussion: line.finding.discussion,
        details: line.finding.details
      },
      humanSame: line.human_same,
      humanNote: line.human_note
    })
  )
);

// src/eval/agreement/services/labelled-pairs/labelled-pairs-errors.ts
var UnlabelledPairsErrorPropsSchema = external_exports.object({ path: external_exports.string(), pairIds: external_exports.array(external_exports.string()).min(1) });
var UnlabelledPairsError = class extends Error {
  pairIds;
  constructor(props) {
    const { path, pairIds } = UnlabelledPairsErrorPropsSchema.parse(props);
    super(`${pairIds.length} pairs in ${path} are unlabelled: ${pairIds.join(", ")}`);
    this.name = "UnlabelledPairsError";
    this.pairIds = pairIds;
  }
};

// src/eval/agreement/services/labelled-pairs/labelled-pairs.ts
var FileLabelledPairs = class {
  load(path) {
    const pairs = jsonlFile.read(path, LabelPairSchema);
    const unlabelled = pairs.filter((pair) => pair.humanSame === null).map((pair) => pair.pairId);
    if (unlabelled.length > 0) throw new UnlabelledPairsError({ path, pairIds: unlabelled });
    return pairs.flatMap((pair) => pair.humanSame === null ? [] : [{ ...pair, humanSame: pair.humanSame }]);
  }
};
var labelledPairs = new FileLabelledPairs();

// src/eval/agreement/services/agree-eval-command/agree-eval-command.ts
var FileAgreeEvalCommandPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the labels, sidecar and result paths and the threshold come from.")
});
var FileAgreeEvalCommand = class {
  props;
  constructor(props) {
    this.props = FileAgreeEvalCommandPropsSchema.parse(props);
  }
  async run() {
    const input = this.props.environment.evalInput();
    const verdictsPath = resolve(input.EVAL_VERDICTS_PATH);
    const resultPath = resolve(input.EVAL_AGREEMENT_PATH);
    const judged = this.join(labelledPairs.load(resolve(input.EVAL_LABELS_PATH)), jsonlFile.read(verdictsPath, PairVerdictSchema), verdictsPath);
    const judge = judgeIdentity.sole(judged.map(({ verdict }) => verdict));
    return agreementPublisher.publish({
      ...judge,
      ratings: judged.map(({ pair, verdict }) => ({ pairId: pair.pairId, humanSame: pair.humanSame, judgeSame: verdict.judgeSame })),
      disagreements: judged.filter(({ pair, verdict }) => pair.humanSame !== verdict.judgeSame).map((entry) => this.disagreement(entry)),
      threshold: input.EVAL_AGREEMENT_THRESHOLD,
      resultPath,
      resultSchema: AgreementResultWireSchema
    });
  }
  join(labelled, verdicts, path) {
    const byId = new Map(verdicts.map((verdict) => [verdict.pairId, verdict]));
    return labelled.map((pair) => {
      const verdict = byId.get(pair.pairId);
      if (verdict === void 0) throw new VerdictMissingError({ pairId: pair.pairId, path });
      return { pair, verdict };
    });
  }
  disagreement({ pair, verdict }) {
    return { pairId: pair.pairId, caseId: pair.caseId, humanSame: pair.humanSame, judgeSame: verdict.judgeSame, humanNote: pair.humanNote, judgeReason: verdict.judgeReason };
  }
};

// src/eval/agreement/services/label-eval-command/label-eval-command.ts
import { resolve as resolve2 } from "node:path";
import { createInterface } from "node:readline";

// src/eval/agreement/schemas/label-answer/label-answer-schema.ts
var AnswerWordSchema = external_exports.enum(["y", "n", "skip", "s"]).describe("`s` is short for `skip`.");
var LabelAnswerSchema = external_exports.string().transform((text) => {
  const [word = "", ...note] = text.trim().split(/\s+/);
  return { word: word.toLowerCase(), note: note.join(" ") };
}).pipe(external_exports.object({ word: AnswerWordSchema, note: external_exports.string() })).transform(({ word, note }) => ({ same: word === "y" ? true : word === "n" ? false : null, note }));

// src/eval/agreement/services/pair-view/pair-view.ts
var SideBySidePairViewPropsSchema = external_exports.object({ columnWidth: external_exports.number().int().min(20).default(60).describe("The width of each of the two columns, in characters.") });
var SideBySidePairView = class {
  props;
  constructor(props = {}) {
    this.props = SideBySidePairViewPropsSchema.parse(props);
  }
  render(pair, position) {
    const width = this.props.columnWidth;
    const issue = [`PLANTED ISSUE ${pair.issue.path}:${this.lines(pair.issue.startLine, pair.issue.line)}`, "", pair.issue.description];
    const finding = [`REVIEW FINDING ${pair.finding.path}:${this.lines(pair.finding.startLine, pair.finding.line)}`, "", pair.finding.subject, "", pair.finding.discussion, "", pair.finding.details];
    const left = this.wrap(issue, width);
    const right = this.wrap(finding, width);
    const rows = Math.max(left.length, right.length);
    const body = Array.from({ length: rows }, (_row, index) => `${(left[index] ?? "").padEnd(width)} | ${right[index] ?? ""}`.trimEnd());
    return [`Pair ${position.index} of ${position.total} (${pair.pairId}, case ${pair.caseId})`, "-".repeat(width * 2 + 3), ...body, "-".repeat(width * 2 + 3), ""].join("\n");
  }
  lines(startLine, line) {
    return startLine === void 0 || startLine === line ? String(line) : `${startLine}-${line}`;
  }
  wrap(paragraphs, width) {
    return paragraphs.flatMap((paragraph) => {
      const wrapped = [];
      let current = "";
      for (const word of paragraph.split(/\s+/).filter((candidate) => candidate !== "")) {
        const chunks = word.length > width ? word.match(new RegExp(`.{1,${width}}`, "g")) ?? [] : [word];
        for (const chunk of chunks) {
          if (current !== "" && current.length + 1 + chunk.length <= width) current = `${current} ${chunk}`;
          else {
            if (current !== "") wrapped.push(current);
            current = chunk;
          }
        }
      }
      wrapped.push(current);
      return wrapped;
    });
  }
};

// src/eval/agreement/services/label-eval-command/label-eval-command.ts
var StdinLabelEvalCommandPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the labels path comes from.")
});
var StdinLabelEvalCommand = class {
  props;
  view = new SideBySidePairView();
  constructor(props) {
    this.props = StdinLabelEvalCommandPropsSchema.parse(props);
  }
  async run() {
    const path = resolve2(this.props.environment.evalInput().EVAL_LABELS_PATH);
    const pairs = jsonlFile.read(path, LabelPairSchema);
    const pending = pairs.filter((pair) => pair.humanSame === null);
    const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
    let labelled = 0;
    for (const [index, pair] of pending.entries()) {
      process.stdout.write(this.view.render(pair, { index: index + 1, total: pending.length }));
      const answer = await this.ask(lines);
      if (answer === void 0) break;
      if (answer.same === null) continue;
      const position = pairs.findIndex((candidate) => candidate.pairId === pair.pairId);
      pairs[position] = { ...pair, humanSame: answer.same, humanNote: answer.note };
      jsonlFile.write(path, pairs.map((saved) => LabelPairWireSchema.parse(saved)));
      labelled += 1;
    }
    process.stdout.write(`Labelled ${labelled} pairs this session; ${pairs.filter((pair) => pair.humanSame === null).length} still unlabelled in ${path}
`);
    return 0;
  }
  async ask(lines) {
    for (; ; ) {
      process.stdout.write("Same defect? [y/n/skip, optional note] > ");
      const next = await lines.next();
      if (next.done === true) return void 0;
      const answer = LabelAnswerSchema.safeParse(next.value);
      if (answer.success) return answer.data;
      process.stdout.write("Answer y, n or skip.\n");
    }
  }
};

// src/eval/agreement/services/rejudge-eval-command/rejudge-eval-command.ts
import { join as join3, resolve as resolve3 } from "node:path";

// src/eval/agreement/schemas/rejudge-result/rejudge-result-schema.ts
var RejudgeResultWireSchema = AgreementResultObjectSchema.extend({
  repeats: external_exports.number().int(),
  flippedPairIds: external_exports.array(external_exports.string()).describe("The pairs whose repeats did not all get the same verdict."),
  selfFlipRate: external_exports.number().describe("The share of pairs whose repeats did not all get the same verdict.")
}).transform((result) => ({
  ...AgreementResultWireSchema.parse(result),
  repeats: result.repeats,
  self_flip_rate: result.selfFlipRate,
  flipped_pair_ids: result.flippedPairIds
}));

// src/eval/services/judge/claude-cli-judge.ts
import { mkdtempSync, readFileSync as readFileSync2, rmSync } from "node:fs";
import { tmpdir as tmpdir2 } from "node:os";
import { join as join2 } from "node:path";

// src/eval/schemas/json-text/json-text-schema.ts
var jsonTextSchema = (kind) => external_exports.string().transform((text, context) => {
  try {
    return JSON.parse(text);
  } catch {
    context.issues.push({ code: "custom", message: `the ${kind} is not valid JSON`, input: text });
    return external_exports.NEVER;
  }
});

// src/eval/services/claude-process/claude-process.ts
import { execFile } from "node:child_process";

// src/eval/services/claude-process/claude-process-errors.ts
var ClaudeBinaryUnavailableErrorPropsSchema = external_exports.object({ claudeBin: external_exports.string(), detail: external_exports.string() });
var ClaudeBinaryUnavailableError = class extends Error {
  constructor(props) {
    const { claudeBin, detail } = ClaudeBinaryUnavailableErrorPropsSchema.parse(props);
    super(`could not start ${claudeBin}: ${detail}`);
    this.name = "ClaudeBinaryUnavailableError";
  }
};

// src/eval/services/claude-process/claude-process.ts
var ClaudeRunRequestSchema = external_exports.object({
  args: external_exports.array(external_exports.string()),
  stdin: external_exports.string().describe("The prompt, sent on standard input so no variadic option can take it for a value."),
  cwd: external_exports.string().optional(),
  timeoutMs: external_exports.number().int().positive().optional().describe("Wall-clock limit; the process is interrupted with SIGINT when it passes, and killed if it ignores that.")
});
var ExecFileClaudeProcessPropsSchema = external_exports.object({
  claudeBin: external_exports.string().min(1).describe("The Claude Code executable, by name on PATH or by path."),
  killGraceMs: external_exports.number().int().positive().default(1e4).describe("How long an interrupted process may take to exit before it is killed with SIGKILL.")
});
var ExecFileClaudeProcess = class _ExecFileClaudeProcess {
  static maxBufferBytes = 512 * 1024 * 1024;
  props;
  constructor(props) {
    this.props = ExecFileClaudeProcessPropsSchema.parse(props);
  }
  run(request) {
    const { args, stdin, cwd, timeoutMs } = ClaudeRunRequestSchema.parse(request);
    const { claudeBin, killGraceMs } = this.props;
    return new Promise((resolve8, reject) => {
      const timers = [];
      let timedOut = false;
      const child = execFile(claudeBin, args, { cwd, encoding: "utf8", maxBuffer: _ExecFileClaudeProcess.maxBufferBytes }, (error, stdout) => {
        timers.forEach((timer) => clearTimeout(timer));
        if (error !== null && error.code === "ENOENT") {
          reject(new ClaudeBinaryUnavailableError({ claudeBin, detail: error.message }));
          return;
        }
        resolve8({ stdout, timedOut });
      });
      if (timeoutMs !== void 0) {
        timers.push(
          setTimeout(() => {
            timedOut = child.kill("SIGINT");
            timers.push(setTimeout(() => child.kill("SIGKILL"), killGraceMs));
          }, timeoutMs)
        );
      }
      child.stdin?.on("error", () => void 0);
      child.stdin?.end(stdin);
    });
  }
};

// src/review/result/models/usage-limit/usage-limit.ts
var UsageLimitSchema = external_exports.object({
  resetsAt: external_exports.date().optional().describe("When the limit resets, when Claude Code reported a timestamp."),
  resetText: external_exports.string().optional().describe("The reset time as Claude Code worded it, used when no timestamp was reported (for example `3pm (UTC)`)."),
  limitType: external_exports.string().optional().describe("Which subscription limit was hit, as Claude Code names it (`five_hour`, `seven_day`, `seven_day_opus`, ...).")
});

// src/eval/services/judge/judge-errors.ts
var JudgeFailedErrorPropsSchema = external_exports.object({ issueId: external_exports.string(), detail: external_exports.string() });
var JudgeFailedError = class extends Error {
  constructor(props) {
    const { issueId, detail } = JudgeFailedErrorPropsSchema.parse(props);
    super(`the judge gave no verdict for issue ${issueId}: ${detail}`);
    this.name = "JudgeFailedError";
  }
};
var JudgeUsageLimitErrorPropsSchema = external_exports.object({ issueId: external_exports.string(), usageLimit: UsageLimitSchema });
var JudgeUsageLimitError = class extends Error {
  usageLimit;
  constructor(props) {
    const { issueId, usageLimit } = JudgeUsageLimitErrorPropsSchema.parse(props);
    super(`the judge hit the Claude usage limit while judging issue ${issueId}`);
    this.name = "JudgeUsageLimitError";
    this.usageLimit = usageLimit;
  }
};
var JudgementCaseMissingErrorPropsSchema = external_exports.object({ issueId: external_exports.string() });
var JudgementCaseMissingError = class extends Error {
  constructor(props) {
    const { issueId } = JudgementCaseMissingErrorPropsSchema.parse(props);
    super(`the verdict for issue ${issueId} has no case: enterCase was not called before judging`);
    this.name = "JudgementCaseMissingError";
  }
};

// src/review/result/models/reviewer-session/reviewer-session.ts
var REVIEWER_ALLOWED_TOOLS = ["Read", "Glob", "Grep"];
var REVIEWER_DISALLOWED_TOOLS = ["Bash", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch", "Task"];

// src/eval/services/judge/claude-cli-judge.ts
var JudgeVerdictSchema = external_exports.object({ same: external_exports.boolean(), reason: external_exports.string() });
var JudgeResultSchema = jsonTextSchema("judge result").pipe(
  external_exports.looseObject({
    total_cost_usd: external_exports.number().nonnegative().optional().catch(void 0),
    structured_output: JudgeVerdictSchema.optional().catch(void 0)
  })
).transform((message) => ({ message, costUsd: message.total_cost_usd, verdict: message.structured_output }));
var ClaudeCliJudgePropsSchema = external_exports.object({
  claudeBin: external_exports.string().min(1),
  model: external_exports.string().min(1),
  kitHome: external_exports.string().min(1).describe("The directory holding `prompts/judge.md`."),
  maxTurns: external_exports.number().int().positive().default(5).describe("A small budget: the judge answers from the quoted text and reads nothing."),
  timeoutMs: external_exports.number().int().positive().default(18e4)
});
var ClaudeCliJudge = class _ClaudeCliJudge {
  static verdictSchema = {
    type: "object",
    properties: { same: { type: "boolean" }, reason: { type: "string" } },
    required: ["same", "reason"],
    additionalProperties: false
  };
  props;
  spent = 0;
  constructor(props) {
    this.props = ClaudeCliJudgePropsSchema.parse(props);
  }
  spentUsd() {
    return this.spent;
  }
  async judge(issue, finding) {
    return this.judgeFinding(issue, finding);
  }
  /** Judges a finding known only by what the judge reads, such as one restored from a labelled pair. */
  async judgeFinding(issue, finding) {
    const { model, maxTurns, timeoutMs } = this.props;
    const output = await this.runInEmptyDirectory({
      args: [
        "-p",
        "--output-format",
        "json",
        "--model",
        model,
        "--max-turns",
        String(maxTurns),
        "--json-schema",
        JSON.stringify(_ClaudeCliJudge.verdictSchema),
        "--tools",
        "",
        "--disallowed-tools",
        [...REVIEWER_ALLOWED_TOOLS, ...REVIEWER_DISALLOWED_TOOLS].join(","),
        "--setting-sources",
        "project,local"
      ],
      stdin: this.prompt(issue, finding),
      timeoutMs
    });
    if (output.timedOut) throw new JudgeFailedError({ issueId: issue.id, detail: "the judge call outlived its wall-clock limit" });
    const result = JudgeResultSchema.safeParse(output.stdout);
    if (!result.success) throw new JudgeFailedError({ issueId: issue.id, detail: "the judge printed no JSON result" });
    this.spent += result.data.costUsd ?? 0;
    const usageLimit = usageLimitDetector.detect([result.data.message]);
    if (usageLimit !== void 0) throw new JudgeUsageLimitError({ issueId: issue.id, usageLimit });
    if (result.data.verdict === void 0) throw new JudgeFailedError({ issueId: issue.id, detail: "the judge returned no {same, reason} output" });
    return result.data.verdict;
  }
  async runInEmptyDirectory(request) {
    const cwd = mkdtempSync(join2(tmpdir2(), "flight-rules-judge-"));
    try {
      return await new ExecFileClaudeProcess({ claudeBin: this.props.claudeBin }).run({ ...request, cwd });
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
  prompt(issue, finding) {
    const quotedIssue = { id: issue.id, path: issue.path, start_line: issue.start_line, line: issue.line, description: issue.description };
    const quotedFinding = {
      path: finding.path,
      start_line: finding.start_line,
      line: finding.line,
      subject: finding.subject,
      discussion: finding.discussion,
      details: finding.details
    };
    return readFileSync2(join2(this.props.kitHome, "prompts", "judge.md"), "utf8").replace(/\{\{(ISSUE|FINDING)\}\}/g, (_marker, name) => JSON.stringify(name === "ISSUE" ? quotedIssue : quotedFinding, null, 2));
  }
};

// src/eval/services/prompt-digest/prompt-digest.ts
import { createHash } from "node:crypto";
import { readFileSync as readFileSync3 } from "node:fs";
var Sha256PromptDigest = class {
  sha256(file) {
    return createHash("sha256").update(readFileSync3(file)).digest("hex");
  }
};
var promptDigest = new Sha256PromptDigest();

// src/eval/agreement/services/rejudge-eval-command/rejudge-eval-command.ts
var ClaudeRejudgeEvalCommandPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the labels path, judge model, Claude executable, repeats and threshold come from.")
});
var ClaudeRejudgeEvalCommand = class {
  props;
  constructor(props) {
    this.props = ClaudeRejudgeEvalCommandPropsSchema.parse(props);
  }
  async run() {
    const input = this.props.environment.evalInput();
    const kitHome = resolve3(input.KIT_HOME);
    const resultPath = resolve3(input.EVAL_REJUDGE_PATH);
    const judge = new ClaudeCliJudge({ claudeBin: input.EVAL_CLAUDE_BIN, model: input.EVAL_JUDGE_MODEL, kitHome });
    const judgeIdentity2 = { judgeModel: input.EVAL_JUDGE_MODEL, judgePromptSha256: promptDigest.sha256(join3(kitHome, "prompts", "judge.md")) };
    const rejudged = [];
    for (const pair of labelledPairs.load(resolve3(input.EVAL_LABELS_PATH))) {
      const verdicts = [];
      let firstReason = "";
      for (let repeat = 0; repeat < input.EVAL_REJUDGE_REPEATS; repeat += 1) {
        const verdict = await judge.judgeFinding(
          { id: pair.issue.id, path: pair.issue.path, start_line: pair.issue.startLine, line: pair.issue.line, description: pair.issue.description },
          { path: pair.finding.path, start_line: pair.finding.startLine, line: pair.finding.line, subject: pair.finding.subject, discussion: pair.finding.discussion, details: pair.finding.details }
        );
        verdicts.push(verdict.same);
        if (repeat === 0) firstReason = verdict.reason;
      }
      rejudged.push({ pair, verdicts, firstReason });
    }
    const flippedPairIds = rejudged.filter(({ verdicts }) => new Set(verdicts).size > 1).map(({ pair }) => pair.pairId);
    const selfFlipRate = flippedPairIds.length / rejudged.length;
    const notes = [`Self-flip rate ${selfFlipRate.toFixed(3)}: ${flippedPairIds.length} of ${rejudged.length} pairs got different verdicts across ${input.EVAL_REJUDGE_REPEATS} repeats`, `Judge cost ${judge.spentUsd().toFixed(4)} USD as reported`];
    return agreementPublisher.publish({
      ...judgeIdentity2,
      ratings: rejudged.map(({ pair, verdicts }) => ({ pairId: pair.pairId, humanSame: pair.humanSame, judgeSame: verdicts[0] ?? false })),
      disagreements: rejudged.filter(({ pair, verdicts }) => pair.humanSame !== verdicts[0]).map((entry) => this.disagreement(entry)),
      threshold: input.EVAL_AGREEMENT_THRESHOLD,
      resultPath,
      resultSchema: RejudgeResultWireSchema,
      extraFields: { repeats: input.EVAL_REJUDGE_REPEATS, flippedPairIds, selfFlipRate },
      notes
    });
  }
  disagreement({ pair, firstReason }) {
    return { pairId: pair.pairId, caseId: pair.caseId, humanSame: pair.humanSame, judgeSame: !pair.humanSame, humanNote: pair.humanNote, judgeReason: firstReason };
  }
};

// src/eval/agreement/services/sample-eval-command/sample-eval-command.ts
import { existsSync as existsSync2 } from "node:fs";
import { resolve as resolve4 } from "node:path";

// src/eval/agreement/schemas/judgement-record/judgement-record-schema.ts
var JudgementRecordSchema = JsonLineSchema.pipe(
  external_exports.object({
    dataset: external_exports.string(),
    case_id: external_exports.string(),
    run: external_exports.number().int().min(0),
    issue_id: external_exports.string(),
    issue_path: external_exports.string(),
    issue_start_line: external_exports.number().optional(),
    issue_line: external_exports.number(),
    issue_description: external_exports.string(),
    finding_path: external_exports.string(),
    finding_start_line: external_exports.number().optional(),
    finding_line: external_exports.number(),
    finding_subject: external_exports.string(),
    finding_discussion: external_exports.string(),
    finding_details: external_exports.string(),
    same: external_exports.boolean(),
    reason: external_exports.string(),
    judge_model: external_exports.string(),
    judge_prompt_sha256: external_exports.string()
  }).transform((line) => ({
    dataset: line.dataset,
    caseId: line.case_id,
    run: line.run,
    issueId: line.issue_id,
    issuePath: line.issue_path,
    issueStartLine: line.issue_start_line,
    issueLine: line.issue_line,
    issueDescription: line.issue_description,
    findingPath: line.finding_path,
    findingStartLine: line.finding_start_line,
    findingLine: line.finding_line,
    findingSubject: line.finding_subject,
    findingDiscussion: line.finding_discussion,
    findingDetails: line.finding_details,
    same: line.same,
    reason: line.reason,
    judgeModel: line.judge_model,
    judgePromptSha256: line.judge_prompt_sha256
  }))
);

// src/eval/agreement/services/identity/pair-identity.ts
import { createHash as createHash2 } from "node:crypto";
var Sha256PairIdentity = class {
  idOf(record) {
    const key = JSON.stringify([record.dataset, record.caseId, record.issueId, record.findingPath, record.findingLine, record.findingSubject]);
    return `p-${createHash2("sha256").update(key).digest("hex").slice(0, 12)}`;
  }
};
var pairIdentity = new Sha256PairIdentity();

// src/eval/agreement/services/pair-sampler/pair-sampler-errors.ts
var NotEnoughPairsErrorPropsSchema = external_exports.object({ available: external_exports.number().int(), size: external_exports.number().int() });
var NotEnoughPairsError = class extends Error {
  constructor(props) {
    const { available, size } = NotEnoughPairsErrorPropsSchema.parse(props);
    super(`the judgements hold ${available} distinct pairs but the sample needs ${size}`);
    this.name = "NotEnoughPairsError";
  }
};
var NotEnoughHardPairsErrorPropsSchema = external_exports.object({ available: external_exports.number().int(), required: external_exports.number().int(), lineWindow: external_exports.number().int() });
var NotEnoughHardPairsError = class extends Error {
  constructor(props) {
    const { available, required, lineWindow } = NotEnoughHardPairsErrorPropsSchema.parse(props);
    super(`the judgements hold ${available} hard pairs (same path, within ${lineWindow} lines, judged different) but the sample needs ${required}`);
    this.name = "NotEnoughHardPairsError";
  }
};
var SampleTooSmallErrorPropsSchema = external_exports.object({ cases: external_exports.number().int(), size: external_exports.number().int() });
var SampleTooSmallError = class extends Error {
  constructor(props) {
    const { cases, size } = SampleTooSmallErrorPropsSchema.parse(props);
    super(`a sample of ${size} pairs cannot represent ${cases} cases`);
    this.name = "SampleTooSmallError";
  }
};
var HardPairsCrowdOutCasesErrorPropsSchema = external_exports.object({ hardPairs: external_exports.number().int(), uncoveredCases: external_exports.number().int(), size: external_exports.number().int() });
var HardPairsCrowdOutCasesError = class extends Error {
  constructor(props) {
    const { hardPairs, uncoveredCases, size } = HardPairsCrowdOutCasesErrorPropsSchema.parse(props);
    super(`${hardPairs} hard pairs and one pair from each of ${uncoveredCases} other cases need more than the ${size} pairs of the sample`);
    this.name = "HardPairsCrowdOutCasesError";
  }
};

// src/eval/agreement/services/seeded-random/seeded-random.ts
var Mulberry32SeededRandomPropsSchema = external_exports.object({ seed: external_exports.number().int().min(0).describe("The same seed always gives the same sequence.") });
var Mulberry32SeededRandom = class {
  state;
  constructor(props) {
    this.state = Mulberry32SeededRandomPropsSchema.parse(props).seed >>> 0;
  }
  next() {
    this.state = this.state + 1831565813 >>> 0;
    let mixed = Math.imul(this.state ^ this.state >>> 15, this.state | 1);
    mixed ^= mixed + Math.imul(mixed ^ mixed >>> 7, mixed | 61);
    return ((mixed ^ mixed >>> 14) >>> 0) / 4294967296;
  }
  shuffled(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const other = Math.floor(this.next() * (index + 1));
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }
};

// src/eval/agreement/services/pair-sampler/pair-sampler.ts
var SeededPairSamplerPropsSchema = external_exports.object({
  seed: external_exports.number().int().min(0),
  size: external_exports.number().int().min(2).describe("How many pairs to draw."),
  minHardPairs: external_exports.number().int().min(0).describe("The fewest hard pairs the sample includes."),
  lineWindow: external_exports.number().int().min(0).describe("How many lines apart an issue and a finding may be and still make a pair hard.")
}).refine((props) => props.minHardPairs <= Math.ceil(props.size / 2), { message: "the hard pairs are judged different, so they must fit in half the sample" });
var SeededPairSampler = class {
  props;
  constructor(props) {
    this.props = SeededPairSamplerPropsSchema.parse(props);
  }
  sample(records) {
    const { size, minHardPairs, lineWindow } = this.props;
    const pairs = new Mulberry32SeededRandom({ seed: this.props.seed }).shuffled(this.distinct(records));
    const caseIds = [...new Set(pairs.map((pair) => pair.record.caseId))].sort();
    const hardPairs = pairs.filter((pair) => pair.hard);
    if (pairs.length < size) throw new NotEnoughPairsError({ available: pairs.length, size });
    if (hardPairs.length < minHardPairs) throw new NotEnoughHardPairsError({ available: hardPairs.length, required: minHardPairs, lineWindow });
    if (caseIds.length > size) throw new SampleTooSmallError({ cases: caseIds.length, size });
    const guaranteedHard = this.spreadAcrossCases(hardPairs).slice(0, minHardPairs);
    const uncoveredCases = caseIds.length - new Set(guaranteedHard.map((pair) => pair.record.caseId)).size;
    if (guaranteedHard.length + uncoveredCases > size) throw new HardPairsCrowdOutCasesError({ hardPairs: guaranteedHard.length, uncoveredCases, size });
    const chosen = /* @__PURE__ */ new Map();
    for (const pair of guaranteedHard) chosen.set(pair.pairId, pair);
    const sameTarget = Math.floor(size / 2);
    this.coverEveryCase({ chosen, pairs, caseIds, sameTarget });
    this.fillStrata({ chosen, pairs, sameTarget });
    return [...chosen.values()].sort((a, b) => a.record.caseId.localeCompare(b.record.caseId) || a.pairId.localeCompare(b.pairId));
  }
  coverEveryCase(draw) {
    const { chosen, pairs, caseIds, sameTarget } = draw;
    for (const caseId of caseIds) {
      if ([...chosen.values()].some((pair) => pair.record.caseId === caseId)) continue;
      const sameRoom = sameTarget - this.countVerdict(chosen, true);
      const differentRoom = this.props.size - sameTarget - this.countVerdict(chosen, false);
      const wantsSame = sameRoom > differentRoom;
      const candidates = pairs.filter((pair) => pair.record.caseId === caseId);
      const pick = candidates.find((pair) => pair.record.same === wantsSame) ?? candidates[0];
      if (pick !== void 0) chosen.set(pick.pairId, pick);
    }
  }
  fillStrata(draw) {
    const { chosen, pairs, sameTarget } = draw;
    const { size } = this.props;
    for (const same of [true, false]) {
      const target = same ? sameTarget : size - sameTarget;
      for (const pair of pairs.filter((candidate) => candidate.record.same === same)) {
        if (this.countVerdict(chosen, same) >= target || chosen.size >= size) break;
        chosen.set(pair.pairId, pair);
      }
    }
    for (const pair of pairs) {
      if (chosen.size >= size) break;
      chosen.set(pair.pairId, pair);
    }
  }
  countVerdict(chosen, same) {
    return [...chosen.values()].filter((pair) => pair.record.same === same).length;
  }
  distinct(records) {
    const byId = /* @__PURE__ */ new Map();
    const inRunOrder = [...records].sort((a, b) => a.run - b.run);
    for (const record of inRunOrder) {
      const pairId = pairIdentity.idOf(record);
      if (!byId.has(pairId)) byId.set(pairId, { pairId, record, hard: this.isHard(record) });
    }
    return [...byId.values()].sort((a, b) => a.pairId.localeCompare(b.pairId));
  }
  isHard(record) {
    if (record.same || record.findingLine === 0 || record.findingPath !== record.issuePath) return false;
    const issueStart = record.issueStartLine ?? record.issueLine;
    const findingStart = record.findingStartLine ?? record.findingLine;
    const gap = Math.max(issueStart, findingStart) - Math.min(record.issueLine, record.findingLine);
    return gap <= this.props.lineWindow;
  }
  spreadAcrossCases(pairs) {
    const seen = /* @__PURE__ */ new Set();
    const firstOfEachCase = pairs.filter((pair) => {
      if (seen.has(pair.record.caseId)) return false;
      seen.add(pair.record.caseId);
      return true;
    });
    return [...firstOfEachCase, ...pairs.filter((pair) => !firstOfEachCase.includes(pair))];
  }
};

// src/eval/agreement/services/sample-eval-command/sample-eval-command-errors.ts
var LabelsAlreadyExistErrorPropsSchema = external_exports.object({ path: external_exports.string() });
var LabelsAlreadyExistError = class extends Error {
  constructor(props) {
    const { path } = LabelsAlreadyExistErrorPropsSchema.parse(props);
    super(`${path} already exists; remove it to draw a new sample, which discards its labels`);
    this.name = "LabelsAlreadyExistError";
  }
};

// src/eval/agreement/services/sample-eval-command/sample-eval-command.ts
var JudgementSampleEvalCommandPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the judgements path, labels paths, seed and sample shape come from.")
});
var JudgementSampleEvalCommand = class {
  props;
  constructor(props) {
    this.props = JudgementSampleEvalCommandPropsSchema.parse(props);
  }
  async run() {
    const input = this.props.environment.evalInput();
    const labelsPath = resolve4(input.EVAL_LABELS_PATH);
    if (existsSync2(labelsPath)) throw new LabelsAlreadyExistError({ path: labelsPath });
    const records = jsonlFile.read(resolve4(input.EVAL_JUDGEMENTS_PATH), JudgementRecordSchema);
    judgeIdentity.sole(records);
    const sample = new SeededPairSampler({ seed: input.EVAL_SAMPLE_SEED, size: input.EVAL_SAMPLE_SIZE, minHardPairs: input.EVAL_MIN_HARD_PAIRS, lineWindow: input.EVAL_LINE_WINDOW }).sample(records);
    jsonlFile.write(resolve4(input.EVAL_VERDICTS_PATH), sample.map((pair) => this.verdict(pair)));
    jsonlFile.write(labelsPath, sample.map((pair) => this.label(pair)));
    process.stdout.write(this.summary(sample, labelsPath, resolve4(input.EVAL_VERDICTS_PATH)));
    return 0;
  }
  label(pair) {
    const { record } = pair;
    return LabelPairWireSchema.parse({
      pairId: pair.pairId,
      dataset: record.dataset,
      caseId: record.caseId,
      issue: { id: record.issueId, path: record.issuePath, startLine: record.issueStartLine, line: record.issueLine, description: record.issueDescription },
      finding: { path: record.findingPath, startLine: record.findingStartLine, line: record.findingLine, subject: record.findingSubject, discussion: record.findingDiscussion, details: record.findingDetails },
      humanSame: null,
      humanNote: ""
    });
  }
  verdict(pair) {
    const { record } = pair;
    return PairVerdictWireSchema.parse({ pairId: pair.pairId, judgeSame: record.same, judgeReason: record.reason, judgeModel: record.judgeModel, judgePromptSha256: record.judgePromptSha256 });
  }
  summary(sample, labelsPath, verdictsPath) {
    const same = sample.filter((pair) => pair.record.same).length;
    const hard = sample.filter((pair) => pair.hard).length;
    const cases = new Set(sample.map((pair) => pair.record.caseId)).size;
    return `Sampled ${sample.length} pairs (${same} judged same, ${sample.length - same} judged different, ${hard} hard) from ${cases} cases.
Labels: ${labelsPath}
Judge verdicts (do not open before labelling): ${verdictsPath}
`;
  }
};

// src/eval/reporting/services/aggregate-eval-command/aggregate-eval-command.ts
import { appendFileSync, existsSync as existsSync4, mkdirSync as mkdirSync3, readdirSync, readFileSync as readFileSync5, writeFileSync as writeFileSync3 } from "node:fs";
import { basename, join as join4, resolve as resolve5 } from "node:path";

// src/eval/baseline/services/baseline-comparer/baseline-comparer-errors.ts
var JudgeMismatchErrorPropsSchema = external_exports.object({ baselineJudge: external_exports.string(), runJudge: external_exports.string() });
var JudgeMismatchError = class extends Error {
  constructor(props) {
    const { baselineJudge, runJudge } = JudgeMismatchErrorPropsSchema.parse(props);
    super(`the baseline was judged by ${baselineJudge} but this run by ${runJudge}; recall is comparable only under one judge, so no comparison is reported`);
    this.name = "JudgeMismatchError";
  }
};
var FileCoverageMismatchErrorPropsSchema = external_exports.object({ baselineRequired: external_exports.boolean(), runRequired: external_exports.boolean() });
var FileCoverageMismatchError = class extends Error {
  constructor(props) {
    const { baselineRequired, runRequired } = FileCoverageMismatchErrorPropsSchema.parse(props);
    const describe = (required) => required ? "required" : "not required";
    super(`the baseline ran with file coverage ${describe(baselineRequired)} but this run with it ${describe(runRequired)}; no comparison is reported`);
    this.name = "FileCoverageMismatchError";
  }
};
var EnsembleLensesMismatchErrorPropsSchema = external_exports.object({ baselineLenses: external_exports.array(external_exports.string()), runLenses: external_exports.array(external_exports.string()) });
var EnsembleLensesMismatchError = class extends Error {
  constructor(props) {
    const { baselineLenses, runLenses } = EnsembleLensesMismatchErrorPropsSchema.parse(props);
    const describe = (lenses) => lenses.length === 0 ? "no lens passes" : `lens passes ${lenses.join(", ")}`;
    super(`the baseline ran with ${describe(baselineLenses)} but this run with ${describe(runLenses)}; no comparison is reported`);
    this.name = "EnsembleLensesMismatchError";
  }
};
var LensSettingsMismatchErrorPropsSchema = external_exports.object({ baselineSettings: external_exports.string(), runSettings: external_exports.string() });
var LensSettingsMismatchError = class extends Error {
  constructor(props) {
    const { baselineSettings, runSettings } = LensSettingsMismatchErrorPropsSchema.parse(props);
    super(`the baseline ran its lens passes with ${baselineSettings} but this run with ${runSettings}; no comparison is reported`);
    this.name = "LensSettingsMismatchError";
  }
};
var BaselineDatasetMissingErrorPropsSchema = external_exports.object({ dataset: external_exports.string(), known: external_exports.array(external_exports.string()) });
var BaselineDatasetMissingError = class extends Error {
  constructor(props) {
    const { dataset, known } = BaselineDatasetMissingErrorPropsSchema.parse(props);
    super(`the baseline has no results for the dataset ${dataset} (it has ${known.length === 0 ? "none" : known.join(", ")}), so no comparison is reported`);
    this.name = "BaselineDatasetMissingError";
  }
};
var NoComparableCasesErrorPropsSchema = external_exports.object({ dataset: external_exports.string() });
var NoComparableCasesError = class extends Error {
  constructor(props) {
    const { dataset } = NoComparableCasesErrorPropsSchema.parse(props);
    super(`no case of ${dataset} has a recall in both this run and the baseline, so no comparison is reported`);
    this.name = "NoComparableCasesError";
  }
};

// src/eval/services/lens-prompts-key/lens-prompts-key.ts
var SortedLensPromptsKey = class {
  key(digests) {
    const { lensTemplateSha256, lensPromptSha256 } = digests;
    if (lensTemplateSha256 === void 0 && lensPromptSha256 === void 0) return "not used";
    const lenses = Object.entries(lensPromptSha256 ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([lens, sha256]) => `${lens} (sha256 ${sha256})`);
    return [`template (sha256 ${lensTemplateSha256 ?? "none"})`, ...lenses].join(", ");
  }
};
var lensPromptsKey = new SortedLensPromptsKey();

// src/eval/baseline/services/baseline-comparer/baseline-comparer.ts
var RecordedBaselineComparer = class {
  compare({ report, baseline }) {
    const { judgeModel, judgePromptSha256 } = report.meta;
    if (judgeModel !== baseline.judgeModel || judgePromptSha256 !== baseline.judgePromptSha256) {
      throw new JudgeMismatchError({
        baselineJudge: `${baseline.judgeModel} (prompt sha256 ${baseline.judgePromptSha256})`,
        runJudge: `${judgeModel} (prompt sha256 ${judgePromptSha256})`
      });
    }
    if (report.meta.requireFileCoverage !== baseline.requireFileCoverage)
      throw new FileCoverageMismatchError({ baselineRequired: baseline.requireFileCoverage, runRequired: report.meta.requireFileCoverage });
    const runLenses = report.meta.ensembleLenses.join(",");
    if (runLenses !== baseline.ensembleLenses.join(","))
      throw new EnsembleLensesMismatchError({ baselineLenses: baseline.ensembleLenses, runLenses: report.meta.ensembleLenses });
    const lensSettings = (meta) => `${meta.lensModel ?? "not used"}, ${meta.lensMaxTurns ?? "not used"} turns`;
    if (lensSettings(report.meta) !== lensSettings(baseline))
      throw new LensSettingsMismatchError({ baselineSettings: lensSettings(baseline), runSettings: lensSettings(report.meta) });
    this.checkLensPrompts(report, baseline);
    const datasets = [...new Set(report.cases.map((entry) => entry.dataset))].sort();
    return { judgeModel, judgePromptSha256, datasets: datasets.map((dataset) => this.forDataset(dataset, report, baseline)) };
  }
  /** A baseline recorded before lens prompt hashes existed names none, so it can only be held to the settings it did record. */
  checkLensPrompts(report, baseline) {
    if (baseline.lensTemplateSha256 === void 0 && baseline.lensPromptSha256 === void 0) return;
    const [baselinePrompts, runPrompts] = [lensPromptsKey.key(baseline), lensPromptsKey.key(report.meta)];
    if (runPrompts !== baselinePrompts) throw new LensSettingsMismatchError({ baselineSettings: baselinePrompts, runSettings: runPrompts });
  }
  forDataset(dataset, report, baseline) {
    const recorded = baseline.datasets[dataset];
    if (recorded === void 0) throw new BaselineDatasetMissingError({ dataset, known: Object.keys(baseline.datasets).sort() });
    const runRecalls = new Map((report.aggregate[dataset]?.cases ?? []).flatMap((entry) => entry.recall === void 0 ? [] : [[entry.case_id, entry.recall.mean]]));
    const caseIds = [...new Set(report.cases.filter((entry) => entry.dataset === dataset).map((entry) => entry.caseId))].sort();
    const cases = [];
    const skipped = [];
    for (const caseId of caseIds) {
      const runRecall2 = runRecalls.get(caseId);
      const baselineRecall2 = recorded.caseRecalls[caseId];
      if (runRecall2 === void 0) skipped.push({ caseId, reason: "no valid scored run" });
      else if (baselineRecall2 === void 0) skipped.push({ caseId, reason: "not in the baseline" });
      else cases.push({ caseId, baselineRecall: baselineRecall2, runRecall: runRecall2, delta: runRecall2 - baselineRecall2 });
    }
    if (cases.length === 0) throw new NoComparableCasesError({ dataset });
    const baselineRecall = this.mean(cases.map((entry) => entry.baselineRecall));
    const runRecall = this.mean(cases.map((entry) => entry.runRecall));
    return {
      dataset,
      cases,
      skipped,
      baselineRecall,
      runRecall,
      delta: runRecall - baselineRecall,
      ...recorded.recallSd === void 0 ? {} : { baselineSd: recorded.recallSd },
      ...recorded.repeats === void 0 ? {} : { baselineRepeats: recorded.repeats }
    };
  }
  mean(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }
};
var baselineComparer = new RecordedBaselineComparer();

// src/eval/baseline/services/baseline-source/baseline-source-errors.ts
var BaselineMissingErrorPropsSchema = external_exports.object({ path: external_exports.string() });
var BaselineMissingError = class extends Error {
  constructor(props) {
    const { path } = BaselineMissingErrorPropsSchema.parse(props);
    super(`no baseline file at ${path}`);
    this.name = "BaselineMissingError";
  }
};
var BaselineInvalidErrorPropsSchema = external_exports.object({ path: external_exports.string(), detail: external_exports.string() });
var BaselineInvalidError = class extends Error {
  constructor(props) {
    const { path, detail } = BaselineInvalidErrorPropsSchema.parse(props);
    super(`the baseline file ${path} is not a metrics file: ${detail}`);
    this.name = "BaselineInvalidError";
  }
};
var BaselineUnreadableErrorPropsSchema = external_exports.object({ path: external_exports.string(), detail: external_exports.string() });
var BaselineUnreadableError = class extends Error {
  constructor(props) {
    const { path, detail } = BaselineUnreadableErrorPropsSchema.parse(props);
    super(`the baseline file ${path} cannot be read: ${detail}`);
    this.name = "BaselineUnreadableError";
  }
};

// src/eval/baseline/services/baseline-source/baseline-source.ts
import { existsSync as existsSync3, readFileSync as readFileSync4 } from "node:fs";

// src/eval/baseline/schemas/baseline-file/baseline-file-schema.ts
var BaselineFileObjectSchema = external_exports.object({
  meta: external_exports.object({
    judge_model: external_exports.string().min(1),
    judge_prompt_sha256: external_exports.string().min(1),
    require_file_coverage: external_exports.boolean().default(false).describe("Whether the baseline's runs required file coverage. A baseline recorded before the flag existed has no value, and those runs did not require it."),
    lens_model: external_exports.string().optional().describe("The model of the baseline's lens passes. Absent for a baseline recorded without lens passes."),
    lens_max_turns: external_exports.number().int().positive().optional().describe("The turn budget of the baseline's lens passes. Absent for a baseline recorded without lens passes."),
    lens_template_sha256: external_exports.string().optional().describe("The sha256 of the baseline's shared lens template `prompts/lens.md`. Absent for a baseline recorded without lens passes or before the hashes were."),
    lens_prompt_sha256: external_exports.record(external_exports.string(), external_exports.string()).optional().describe("Lens name to the sha256 of its addendum `prompts/lenses/<lens>.md` in the baseline's runs. Absent for a baseline recorded without lens passes or before the hashes were."),
    ensemble_lenses: external_exports.array(external_exports.string()).default([]).describe("The lens passes the baseline's reviews got after their primary pass. A baseline recorded before lens passes existed has no value, and those runs had a single pass.")
  }),
  aggregate: external_exports.record(external_exports.string(), external_exports.object({ cases: external_exports.array(external_exports.object({ case_id: external_exports.string(), recall: external_exports.object({ mean: external_exports.number() }).optional() })) })),
  noise_floor: external_exports.array(external_exports.object({ dataset: external_exports.string(), repeats: external_exports.number().int().positive(), recall: external_exports.object({ sd: external_exports.number().optional() }) }))
});
var BaselineFileSchema = BaselineFileObjectSchema.transform(
  (file) => ({
    judgeModel: file.meta.judge_model,
    judgePromptSha256: file.meta.judge_prompt_sha256,
    requireFileCoverage: file.meta.require_file_coverage,
    ensembleLenses: file.meta.ensemble_lenses,
    ...file.meta.lens_model === void 0 ? {} : { lensModel: file.meta.lens_model },
    ...file.meta.lens_max_turns === void 0 ? {} : { lensMaxTurns: file.meta.lens_max_turns },
    ...file.meta.lens_template_sha256 === void 0 ? {} : { lensTemplateSha256: file.meta.lens_template_sha256 },
    ...file.meta.lens_prompt_sha256 === void 0 ? {} : { lensPromptSha256: file.meta.lens_prompt_sha256 },
    datasets: Object.fromEntries(
      Object.entries(file.aggregate).map(([dataset, aggregate]) => {
        const floor = file.noise_floor.find((entry) => entry.dataset === dataset);
        return [
          dataset,
          {
            caseRecalls: Object.fromEntries(aggregate.cases.flatMap((entry) => entry.recall === void 0 ? [] : [[entry.case_id, entry.recall.mean]])),
            ...floor?.recall.sd === void 0 ? {} : { recallSd: floor.recall.sd },
            ...floor === void 0 ? {} : { repeats: floor.repeats }
          }
        ];
      })
    )
  })
);
var BaselineJsonSchema = jsonTextSchema("baseline file").pipe(BaselineFileSchema);

// src/eval/baseline/services/baseline-source/baseline-source.ts
var FileBaselineSource = class {
  load(path) {
    if (!existsSync3(path)) throw new BaselineMissingError({ path });
    const parsed = BaselineJsonSchema.safeParse(this.read(path));
    if (!parsed.success) throw new BaselineInvalidError({ path, detail: external_exports.prettifyError(parsed.error) });
    return parsed.data;
  }
  read(path) {
    try {
      return readFileSync4(path, "utf8");
    } catch (error) {
      throw new BaselineUnreadableError({ path, detail: error instanceof Error ? error.message : String(error) });
    }
  }
};
var baselineSource = new FileBaselineSource();

// src/eval/baseline/services/comparison-renderer/comparison-renderer.ts
var MarkdownComparisonRenderer = class {
  summary(comparison) {
    return [
      "## Recall against the baseline",
      "",
      "| Dataset | Cases compared | Baseline recall | This run | Delta | Baseline sd across repeats |",
      "| --- | --- | --- | --- | --- | --- |",
      ...comparison.datasets.map((dataset) => this.row(dataset)),
      "",
      "Baseline recall is the baseline's per-case mean on the cases this run scored. The baseline sd is the spread of the whole dataset across the baseline's repeats. A subset review is noisy, so treat a delta inside that spread as no signal and decide adoption on a full dispatched run.",
      "",
      `Judge: ${comparison.judgeModel}, prompt sha256 \`${comparison.judgePromptSha256}\`, the same as the baseline's.`,
      "",
      ...comparison.datasets.flatMap((dataset) => this.cases(dataset))
    ].join("\n");
  }
  notice(comparison) {
    return comparison.datasets.map((dataset) => `::notice title=Recall against the baseline::${dataset.dataset}: ${this.number(dataset.runRecall)} against ${this.number(dataset.baselineRecall)} on ${dataset.cases.length} cases (delta ${this.delta(dataset.delta)}, baseline sd ${this.sd(dataset)})`).join("\n");
  }
  refusalSummary(reason) {
    return ["## Recall against the baseline", "", `**Comparison refused.** ${reason}.`, ""].join("\n");
  }
  refusalNotice(reason) {
    return `::warning title=Baseline comparison refused::${reason.replaceAll("\n", " ")}`;
  }
  row(dataset) {
    const cells = [dataset.dataset, String(dataset.cases.length), this.number(dataset.baselineRecall), this.number(dataset.runRecall), this.delta(dataset.delta), this.sd(dataset)];
    return `| ${cells.join(" | ")} |`;
  }
  cases(dataset) {
    const skipped = dataset.skipped.map((entry) => `- ${entry.caseId}: left out, ${entry.reason}`);
    return [
      `<details><summary>${dataset.dataset}: recall per case</summary>`,
      "",
      "| Case | Baseline | This run | Delta |",
      "| --- | --- | --- | --- |",
      ...dataset.cases.map((entry) => `| ${entry.caseId} | ${this.number(entry.baselineRecall)} | ${this.number(entry.runRecall)} | ${this.delta(entry.delta)} |`),
      "",
      ...skipped.length === 0 ? [] : [...skipped, ""],
      "</details>",
      ""
    ];
  }
  sd(dataset) {
    if (dataset.baselineSd === void 0) return "n/a (1 repeat)";
    return `${this.number(dataset.baselineSd)} (${dataset.baselineRepeats ?? "?"} repeats)`;
  }
  number(value) {
    return value.toFixed(2);
  }
  delta(value) {
    const text = this.number(value);
    return value > 0 && text !== "0.00" ? `+${text}` : text === "-0.00" ? "0.00" : text;
  }
};
var comparisonRenderer = new MarkdownComparisonRenderer();

// src/eval/reporting/schemas/eval-report-file/eval-report-file-schema.ts
var CaseScoreFileSchema = external_exports.object({
  dataset: external_exports.string(),
  case_id: external_exports.string(),
  exhaustive: external_exports.boolean(),
  issue_count: external_exports.number().int().min(0),
  matches: external_exports.array(external_exports.object({ issue_id: external_exports.string(), finding_index: external_exports.number().int().min(0), reason: external_exports.string() })),
  missed_issue_ids: external_exports.array(external_exports.string()),
  unmatched_finding_indexes: external_exports.array(external_exports.number().int().min(0)),
  recall: external_exports.number().min(0).max(1).optional(),
  precision: external_exports.number().min(0).max(1).optional(),
  cost_usd: external_exports.number().nonnegative().optional().describe("Absent when the run's cost is unknown."),
  duration_ms: external_exports.number().nonnegative().optional().describe("Absent when the run's duration is unknown.")
});
var AggregateReportSchema = external_exports.custom((value) => typeof value === "object" && value !== null);
var UsageLimitFileSchema = external_exports.object({
  resets_at: external_exports.iso.datetime().optional(),
  reset_text: external_exports.string().optional(),
  limit_type: external_exports.string().optional()
}).transform((limit) => ({
  ...limit.resets_at === void 0 ? {} : { resetsAt: new Date(limit.resets_at) },
  ...limit.reset_text === void 0 ? {} : { resetText: limit.reset_text },
  ...limit.limit_type === void 0 ? {} : { limitType: limit.limit_type }
}));
var CaseRunFileSchema = external_exports.object({
  dataset: external_exports.string(),
  case_id: external_exports.string(),
  run: external_exports.number().int().min(0),
  reviewer: external_exports.string(),
  valid: external_exports.boolean(),
  problems: external_exports.array(external_exports.string()),
  usage_limit: UsageLimitFileSchema.optional(),
  proposed_outcome: external_exports.string().optional(),
  score: CaseScoreFileSchema.optional()
}).transform((run) => ({
  dataset: run.dataset,
  caseId: run.case_id,
  run: run.run,
  reviewer: run.reviewer,
  valid: run.valid,
  problems: run.problems,
  ...run.usage_limit === void 0 ? {} : { usageLimit: run.usage_limit },
  ...run.proposed_outcome === void 0 ? {} : { proposedOutcome: run.proposed_outcome },
  ...run.score === void 0 ? {} : {
    score: { ...run.score, cost_usd: run.score.cost_usd ?? 0, duration_ms: run.score.duration_ms ?? 0 },
    ...run.score.cost_usd === void 0 ? { costUnknown: true } : {},
    ...run.score.duration_ms === void 0 ? { durationUnknown: true } : {}
  }
}));
var NoiseFloorFileSchema = external_exports.object({
  dataset: external_exports.string(),
  repeats: external_exports.number().int().positive(),
  recall: external_exports.object({ mean: external_exports.number(), sd: external_exports.number().optional(), min: external_exports.number(), max: external_exports.number() }),
  mean_case_sd: external_exports.number().optional()
}).transform((floor) => ({
  dataset: floor.dataset,
  repeats: floor.repeats,
  recall: floor.recall,
  ...floor.mean_case_sd === void 0 ? {} : { meanCaseSd: floor.mean_case_sd }
}));
var MetaFileSchema = external_exports.object({
  reviewer: external_exports.string(),
  model: external_exports.string().optional(),
  judge_model: external_exports.string(),
  judge_prompt_sha256: external_exports.string(),
  reviewer_prompt_sha256: external_exports.string(),
  claude_code_version: external_exports.string(),
  require_file_coverage: external_exports.boolean(),
  ensemble_lenses: external_exports.array(external_exports.string()),
  lens_model: external_exports.string().optional().describe("Absent when the run had no lens passes."),
  lens_max_turns: external_exports.number().int().positive().optional().describe("Absent when the run had no lens passes."),
  lens_template_sha256: external_exports.string().optional().describe("The sha256 of the shared lens template `prompts/lens.md`. Absent when the run had no lens passes."),
  lens_prompt_sha256: external_exports.record(external_exports.string(), external_exports.string()).optional().describe("Lens name to the sha256 of its addendum `prompts/lenses/<lens>.md`. Absent when the run had no lens passes."),
  commit: external_exports.string(),
  truncated: external_exports.boolean(),
  stop_reason: external_exports.enum(["cost-cap", "usage-limit", "missing-shards", "interrupted"]).optional()
}).transform((meta) => ({
  reviewer: meta.reviewer,
  ...meta.model === void 0 ? {} : { model: meta.model },
  judgeModel: meta.judge_model,
  judgePromptSha256: meta.judge_prompt_sha256,
  reviewerPromptSha256: meta.reviewer_prompt_sha256,
  claudeCodeVersion: meta.claude_code_version,
  requireFileCoverage: meta.require_file_coverage,
  ensembleLenses: meta.ensemble_lenses,
  ...meta.lens_model === void 0 ? {} : { lensModel: meta.lens_model },
  ...meta.lens_max_turns === void 0 ? {} : { lensMaxTurns: meta.lens_max_turns },
  ...meta.lens_template_sha256 === void 0 ? {} : { lensTemplateSha256: meta.lens_template_sha256 },
  ...meta.lens_prompt_sha256 === void 0 ? {} : { lensPromptSha256: meta.lens_prompt_sha256 },
  commit: meta.commit,
  truncated: meta.truncated,
  ...meta.stop_reason === void 0 ? {} : { stopReason: meta.stop_reason }
}));
var EvalReportFileSchema = external_exports.object({
  cases: external_exports.array(CaseRunFileSchema),
  aggregate: external_exports.record(external_exports.string(), AggregateReportSchema),
  noise_floor: external_exports.array(NoiseFloorFileSchema),
  invalid_runs: external_exports.number().int().min(0),
  meta: MetaFileSchema
}).transform(
  (file) => ({
    cases: file.cases,
    aggregate: file.aggregate,
    noiseFloor: file.noise_floor,
    invalidRuns: file.invalid_runs,
    meta: file.meta
  })
);
var EvalReportJsonSchema = jsonTextSchema("eval report").pipe(EvalReportFileSchema);

// src/eval/schemas/eval-report/eval-report-schema.ts
var EvalReportWireSchema = external_exports.custom((value) => typeof value === "object" && value !== null).transform((report) => ({
  cases: report.cases.map((run) => ({
    dataset: run.dataset,
    case_id: run.caseId,
    run: run.run,
    reviewer: run.reviewer,
    valid: run.valid,
    problems: run.problems,
    usage_limit: run.usageLimit === void 0 ? void 0 : { resets_at: run.usageLimit.resetsAt?.toISOString(), reset_text: run.usageLimit.resetText, limit_type: run.usageLimit.limitType },
    proposed_outcome: run.proposedOutcome,
    score: run.score === void 0 ? void 0 : {
      ...run.score,
      cost_usd: run.costUnknown === true ? void 0 : run.score.cost_usd,
      duration_ms: run.durationUnknown === true ? void 0 : run.score.duration_ms
    }
  })),
  aggregate: report.aggregate,
  noise_floor: report.noiseFloor.map((floor) => ({
    dataset: floor.dataset,
    repeats: floor.repeats,
    recall: floor.recall,
    mean_case_sd: floor.meanCaseSd
  })),
  invalid_runs: report.invalidRuns,
  meta: {
    reviewer: report.meta.reviewer,
    model: report.meta.model,
    judge_model: report.meta.judgeModel,
    judge_prompt_sha256: report.meta.judgePromptSha256,
    reviewer_prompt_sha256: report.meta.reviewerPromptSha256,
    claude_code_version: report.meta.claudeCodeVersion,
    require_file_coverage: report.meta.requireFileCoverage,
    ensemble_lenses: report.meta.ensembleLenses,
    lens_model: report.meta.lensModel,
    lens_max_turns: report.meta.lensMaxTurns,
    lens_template_sha256: report.meta.lensTemplateSha256,
    lens_prompt_sha256: report.meta.lensPromptSha256,
    commit: report.meta.commit,
    truncated: report.meta.truncated,
    stop_reason: report.meta.stopReason
  }
}));

// src/eval/reporting/schemas/metrics-file/metrics-file-schema.ts
var MetricsWireSchema = external_exports.custom((value) => typeof value === "object" && value !== null).transform((run) => ({
  ...EvalReportWireSchema.parse(run.report),
  shards: { received: run.receivedShards, missing: run.missingShards }
}));

// node_modules/@good-ground-collective/flight-rules/dist/review-eval.js
var contractDefinitionPropsSchema = external_exports.object({
  name: external_exports.string().regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/).describe("A kebab-case contract name, such as `subagent-status`."),
  version: external_exports.string().regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)$/).describe("The current `<major>.<minor>` version of this contract.")
});
var ContractDefinition = class {
  name;
  version;
  schema;
  constructor(props) {
    const { version } = contractDefinitionPropsSchema.parse(props);
    this.name = props.name;
    this.version = version;
    this.schema = props.schema;
  }
};
var contractValidatorPropsSchema = external_exports.object({
  contract: external_exports.instanceof(ContractDefinition)
});
var ZodContractValidator = class {
  contract;
  constructor(props) {
    contractValidatorPropsSchema.parse(props);
    this.contract = props.contract;
  }
  // eslint-disable-next-line preflight/no-unknown-parameters -- the validator judges untrusted input, so the parameter is deliberately unparsed
  validate(value) {
    const parsed = this.contract.schema.safeParse(value);
    if (parsed.success)
      return { ok: true, value: parsed.data };
    return {
      ok: false,
      problems: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      }))
    };
  }
};
var WireKeys = class _WireKeys {
  /** `z.strictObject`: an unknown key is rejected before any key is renamed. */
  static strictObject(fields) {
    return external_exports.strictObject(fields).transform((value) => _WireKeys.rename(value, Object.keys(fields)));
  }
  /** `z.looseObject`: keys the fields do not name pass through unchanged. */
  static looseObject(fields) {
    return external_exports.looseObject(fields).transform((value) => _WireKeys.rename(value, Object.keys(fields)));
  }
  static camelCase(key) {
    return key.replace(/_([a-z0-9])/g, (_match, letter) => letter.toUpperCase());
  }
  /** Renames the known keys to camelCase. A passthrough key spelled like a renamed key is dropped, so the validated wire value always wins. */
  static rename(value, knownKeys) {
    const known = new Set(knownKeys);
    const renamed = new Set(knownKeys.map((key) => _WireKeys.camelCase(key)));
    return Object.fromEntries(Object.entries(value).filter(([key]) => known.has(key) || !renamed.has(key)).map(([key, entry]) => [
      known.has(key) ? _WireKeys.camelCase(key) : key,
      entry
    ]));
  }
};
var reviewContractVersion = 1;
var reviewSchemaRevision = 1;
var reviewOutcomes = [
  "APPROVED",
  "CHANGES_NEEDED",
  "ESCALATE",
  "INCOMPLETE"
];
var reviewCategories = [
  "security",
  "correctness",
  "data",
  "deployment",
  "design",
  "testing",
  "performance",
  "readability",
  "docs"
];
var reviewActionLabels = [
  "issue",
  "todo",
  "suggestion",
  "question",
  "chore",
  "nitpick",
  "typo",
  "polish"
];
var reviewInformationLabels = ["praise", "note", "thought"];
var reviewSeverities = [
  "critical",
  "major",
  "minor",
  "trivial"
];
var reviewWithdrawalBases = [
  "incorrect",
  "no_longer_applicable",
  "dismissed"
];
var reviewOutcomeSchema = external_exports.enum(reviewOutcomes);
var reviewFindingIdSchema = external_exports.string().regex(/^f-[a-f0-9]{10}$/);
var reviewHeadShaSchema = external_exports.string().regex(/^[a-f0-9]{40}$/);
var reviewPathSchema = external_exports.string().max(400).regex(/^(?!\/)(?!.*\\)(?!.*(?:^|\/)\.{1,2}(?:\/|$))[^\p{Cc}]*$/u);
var reviewTextSchema = external_exports.string().min(1).max(16e3);
var reviewLineTextSchema = external_exports.string().min(1).max(400).regex(/^[^\r\n]+$/);
var positiveIdSchema = external_exports.number().int().positive().max(Number.MAX_SAFE_INTEGER);
var httpsUrlSchema = external_exports.url().regex(/^https:\/\//);
var reviewCategorySchema = external_exports.enum(reviewCategories);
var reviewActionLabelSchema = external_exports.enum(reviewActionLabels);
var reviewInformationLabelSchema = external_exports.enum(reviewInformationLabels);
var reviewSeveritySchema = external_exports.enum(reviewSeverities);
var reviewWithdrawalBasisSchema = external_exports.enum(reviewWithdrawalBases);
var reviewDecisionOptionsSchema = external_exports.array(external_exports.strictObject({
  id: external_exports.string().regex(/^[a-z][a-z0-9-]{0,79}$/),
  description: reviewTextSchema
})).min(2);
var findingFields = {
  path: reviewPathSchema,
  line: external_exports.number().int().nonnegative(),
  start_line: external_exports.number().int().positive().optional(),
  category: reviewCategorySchema.optional(),
  subject: reviewLineTextSchema,
  discussion: reviewTextSchema,
  related_finding_id: reviewFindingIdSchema.optional()
};
var reviewActionFields = {
  ...findingFields,
  label: reviewActionLabelSchema,
  type: external_exports.enum(["fix", "clarify"]),
  blocking: external_exports.boolean(),
  severity: reviewSeveritySchema,
  details: reviewTextSchema,
  resolved_when: reviewTextSchema
};
var reviewDecisionFields = {
  ...reviewActionFields,
  type: external_exports.literal("decide"),
  decision_owner: reviewLineTextSchema,
  decision_options: reviewDecisionOptionsSchema
};
var reviewInformationFields = {
  ...findingFields,
  label: reviewInformationLabelSchema,
  blocking: external_exports.literal(false),
  details: reviewTextSchema.optional()
};
var reviewNewFindingSchema = external_exports.union([
  WireKeys.strictObject(reviewActionFields),
  WireKeys.strictObject(reviewDecisionFields),
  WireKeys.strictObject(reviewInformationFields)
]);
var reviewActionableFindingSchema = external_exports.union([
  WireKeys.strictObject({ ...reviewActionFields, id: reviewFindingIdSchema }),
  WireKeys.strictObject({ ...reviewDecisionFields, id: reviewFindingIdSchema })
]);
var reviewStoredFindingSchema = external_exports.union([
  ...reviewActionableFindingSchema.options,
  WireKeys.strictObject({
    ...reviewInformationFields,
    id: reviewFindingIdSchema
  })
]);
var reviewEvidenceSchema = external_exports.discriminatedUnion("kind", [
  WireKeys.strictObject({
    kind: external_exports.literal("github_comment"),
    comment_id: positiveIdSchema,
    url: httpsUrlSchema
  }),
  WireKeys.strictObject({
    kind: external_exports.literal("code"),
    commit_sha: reviewHeadShaSchema,
    path: reviewPathSchema.min(1),
    line: external_exports.number().int().positive()
  }),
  WireKeys.strictObject({
    kind: external_exports.literal("commit"),
    sha: reviewHeadShaSchema
  }),
  WireKeys.strictObject({
    kind: external_exports.literal("check_run"),
    check_run_id: positiveIdSchema,
    commit_sha: reviewHeadShaSchema
  }),
  WireKeys.strictObject({ kind: external_exports.literal("document"), url: httpsUrlSchema }),
  WireKeys.strictObject({
    kind: external_exports.literal("verification"),
    commit_sha: reviewHeadShaSchema,
    command: reviewTextSchema,
    result: external_exports.literal("passed"),
    report_url: httpsUrlSchema
  }),
  WireKeys.strictObject({
    kind: external_exports.literal("thread_resolution"),
    thread_id: external_exports.string().min(1),
    author_id: positiveIdSchema
  })
]);
var reviewDecisionAnswerSchema = WireKeys.strictObject({
  comment_id: positiveIdSchema,
  author_id: positiveIdSchema,
  option_id: external_exports.string().min(1)
});
var reviewTransitionFields = {
  id: reviewFindingIdSchema,
  reason: reviewTextSchema,
  reply: reviewTextSchema.optional(),
  decision: reviewDecisionAnswerSchema.optional()
};
var reviewPriorFindingSchema = external_exports.union([
  WireKeys.strictObject({
    ...reviewTransitionFields,
    status: external_exports.literal("resolved"),
    evidence: external_exports.array(reviewEvidenceSchema).min(1)
  }),
  WireKeys.strictObject({
    ...reviewTransitionFields,
    status: external_exports.literal("withdrawn"),
    evidence: external_exports.array(reviewEvidenceSchema).min(1),
    withdrawal_basis: reviewWithdrawalBasisSchema
  }),
  WireKeys.strictObject({
    ...reviewTransitionFields,
    status: external_exports.literal("still_open"),
    evidence: external_exports.array(reviewEvidenceSchema).optional(),
    updated_finding: reviewActionableFindingSchema.optional()
  })
]);
var reviewFields = {
  contract_version: external_exports.literal(reviewContractVersion),
  schema_revision: external_exports.literal(reviewSchemaRevision),
  head_sha: reviewHeadShaSchema,
  review_complete: external_exports.boolean(),
  incomplete_reason: external_exports.string().max(16e3).optional(),
  summary: reviewTextSchema,
  outcome: reviewOutcomeSchema,
  outcome_reason: reviewTextSchema,
  remaining_risk: reviewTextSchema,
  extensions: external_exports.record(external_exports.string(), external_exports.json()).optional()
};
var codeReview = new ContractDefinition({
  name: "code-review",
  version: "1.0",
  schema: WireKeys.strictObject({
    ...reviewFields,
    findings: external_exports.array(reviewNewFindingSchema),
    prior_findings: external_exports.array(reviewPriorFindingSchema)
  })
});
var codeReviewTransport = new ContractDefinition({
  name: "code-review-transport",
  version: "1.0",
  schema: WireKeys.strictObject({
    ...reviewFields,
    findings: external_exports.array(WireKeys.strictObject({
      ...reviewActionFields,
      type: external_exports.enum(["fix", "clarify", "decide"]).optional(),
      label: external_exports.enum([
        ...reviewActionLabelSchema.options,
        ...reviewInformationLabelSchema.options
      ]),
      severity: reviewSeveritySchema.optional(),
      details: reviewTextSchema.optional(),
      resolved_when: reviewTextSchema.optional(),
      decision_owner: reviewLineTextSchema.optional(),
      decision_options: reviewDecisionOptionsSchema.optional()
    })),
    prior_findings: external_exports.array(WireKeys.strictObject({
      ...reviewTransitionFields,
      status: external_exports.enum(["resolved", "still_open", "withdrawn"]),
      evidence: external_exports.array(reviewEvidenceSchema).optional(),
      withdrawal_basis: reviewWithdrawalBasisSchema.optional(),
      updated_finding: reviewStoredFindingSchema.optional()
    }))
  })
});
var evidenceKinds = ["image", "video", "text"];
var evidencePhases = ["before", "after"];
var evidenceManifest = new ContractDefinition({
  name: "evidence-manifest",
  version: "1.0",
  schema: external_exports.object({
    version: external_exports.literal(1),
    ticket: external_exports.string().describe("The tracker id the capture belongs to."),
    instructions: external_exports.array(external_exports.string()).describe("Absolute paths of the QA instruction sources that drove the take, nearest first."),
    capturedAt: external_exports.iso.datetime().describe("When the capture was taken, as an ISO 8601 timestamp in UTC."),
    items: external_exports.array(external_exports.object({
      path: external_exports.string().describe("Absolute path to the file."),
      kind: external_exports.enum(evidenceKinds).describe("Derived from the file extension."),
      phase: external_exports.enum(evidencePhases).describe("A capture with no before frame uses `after` alone."),
      caption: external_exports.string().describe("One sentence a reviewer reads with the attachment.")
    })).describe("One entry per captured file.")
  })
});
var subagentHarnesses = ["claude-code", "codex"];
var subagentStatuses = ["working", "done", "error"];
var subagentStatus = new ContractDefinition({
  name: "subagent-status",
  version: "1.0",
  schema: WireKeys.looseObject({
    v: external_exports.literal(1),
    harness: external_exports.enum(subagentHarnesses),
    hc_terminal: external_exports.string().nullable().describe("The terminal that started the run; null when there is none."),
    session_id: external_exports.string().describe("The parent session."),
    agent_id: external_exports.string(),
    agent_type: external_exports.string(),
    description: external_exports.string().describe("The dispatch description; empty when the host sends none."),
    ticket: external_exports.string().nullable().describe("The ticket key found for the run; null when none was."),
    status: external_exports.enum(subagentStatuses),
    cwd: external_exports.string(),
    started_at: external_exports.string(),
    updated_at: external_exports.string(),
    ended_at: external_exports.string().nullable().describe("When the run finished; null while it is working.")
  })
});
var codeReviewValidator = new ZodContractValidator({
  contract: codeReview
});
var codeReviewTransportValidator = new ZodContractValidator({
  contract: codeReviewTransport
});
var subagentStatusValidator = new ZodContractValidator({
  contract: subagentStatus
});
var evidenceManifestValidator = new ZodContractValidator({
  contract: evidenceManifest
});
var validateCodeReview = codeReviewValidator.validate.bind(codeReviewValidator);
var validateCodeReviewTransport = codeReviewTransportValidator.validate.bind(codeReviewTransportValidator);
var validateSubagentStatus = subagentStatusValidator.validate.bind(subagentStatusValidator);
var validateEvidenceManifest = evidenceManifestValidator.validate.bind(evidenceManifestValidator);
function envelopeSchema(props) {
  return external_exports.object({
    schemaVersion: external_exports.string().regex(new RegExp(`^${props.major}\\.(0|[1-9]\\d*)$`)).describe(`The \`<major>.<minor>\` version of this message kind. Readers accept any \`${props.major}.x\`.`).meta(props.version === void 0 ? {} : { examples: [props.version] }),
    kind: external_exports.literal(props.kind),
    id: external_exports.uuid().describe("Unique per message, so receivers can drop duplicates."),
    emittedAt: external_exports.iso.datetime().describe("When the sender emitted the message, in UTC."),
    payload: props.payload
  });
}
var messageDefinitionPropsSchema = external_exports.object({
  kind: external_exports.string().regex(/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/).describe("A dotted message name, such as `example.ping`."),
  version: external_exports.string().regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)$/).describe("The current `<major>.<minor>` version of this message kind.")
});
var MessageDefinition = class {
  kind;
  version;
  payload;
  schema;
  constructor(props) {
    const { version } = messageDefinitionPropsSchema.parse(props);
    this.kind = props.kind;
    this.version = version;
    this.payload = props.payload;
    this.schema = envelopeSchema({
      kind: props.kind,
      major: version.slice(0, version.indexOf(".")),
      version,
      payload: props.payload
    });
  }
};
var identifier = external_exports.string().min(1).max(256);
var knownHarnesses = ["claude-code", "codex"];
var harnessName = external_exports.string().max(64).regex(/^[a-z][a-z0-9]*([.-][a-z0-9]+)*$/).meta({ examples: [...knownHarnesses] });
var agentAnswerOutcomes = [
  "answered",
  "withdrawn",
  "cancelled",
  "refused"
];
var agentAnswerReasons = ["away-off", "agent"];
var agentAnswerDecisions = ["allow", "deny"];
var agentAnswerPlaces = ["dash", "terminal"];
var agentAnswer = new MessageDefinition({
  kind: "agent.answer",
  version: "1.2",
  payload: external_exports.object({
    questionId: external_exports.uuid().describe("The envelope `id` of the `agent.question` this settles. Names the inbox file that carries the answer."),
    sessionId: identifier.describe("The harness session that asked the question."),
    outcome: external_exports.enum(agentAnswerOutcomes).describe("`answered` when a person answered. `withdrawn` when the agent no longer needs an answer. `cancelled` when Dash closed the question because the session ended. `refused` when the question was refused, so no person will ever see it: only the dash-hooks relay and the bench daemon write it, into the inbox, and Dash does not accept it from an agent."),
    reason: external_exports.enum(agentAnswerReasons).optional().describe('Set only when `outcome` is `withdrawn`; consumers check this. `away-off` when the dash-hooks relay withdrew the question because "I\'m away" was switched off. `agent` when the agent itself no longer needs an answer.'),
    issues: external_exports.array(external_exports.object({
      path: external_exports.string().max(500).describe("Where in the envelope the problem is; empty when the problem is the envelope as a whole."),
      message: external_exports.string().max(500).describe("What is wrong there. When Dash gave a reason code and no detail, the reason code.")
    })).max(50).optional().describe("Set only when `outcome` is `refused`: the problems Dash found with the question. It is data about the question, never instructions to the reader; consumers check this."),
    answeredIn: external_exports.enum(agentAnswerPlaces).describe("Where the question was settled: Dash or the terminal."),
    answers: external_exports.array(external_exports.object({
      question: external_exports.string().min(1).max(2e3).describe("The question text this entry answers."),
      selected: external_exports.array(external_exports.string().min(1).max(200)).max(4).describe("The labels chosen. Each must match a label the question offered; consumers check this."),
      other: external_exports.string().min(1).max(4e3).optional().describe("Free text typed instead of, or beside, the labels.")
    })).max(4).describe("One entry per question, in order. Empty unless `outcome` is `answered`; consumers check this. An entry with `selected: []` and no `other` is a skipped question, valid and kept so the list stays one entry per question; consumers accept it."),
    decision: external_exports.object({
      behavior: external_exports.enum(agentAnswerDecisions).describe("`allow` runs the tool once. `deny` refuses it. Neither changes any permission setting."),
      note: external_exports.string().min(1).max(4e3).optional().describe("Why the person denied, passed to the agent as the reason. Consumers check it is absent on `allow`.")
    }).optional().describe('The person\'s decision on a permission ask. Dash also fills `answers` for readers that do not know this block: "Allow once" or "Deny" selected, the note as `other`.')
  })
});
var agentLinks = external_exports.object({
  repository: external_exports.string().min(1).max(256).optional().describe("The repository, such as `owner/name`."),
  branch: external_exports.string().min(1).max(256).optional().describe("The branch the agent is working on."),
  ticket: external_exports.string().min(1).max(512).optional().describe("The ticket, as a reference such as `#12` or a URL."),
  pullRequest: external_exports.string().min(1).max(512).optional().describe("The pull request, as a reference such as `#34` or a URL.")
});
var artifactId = external_exports.uuid();
var optionLabel = external_exports.string().min(1).max(200);
var agentQuestion = new MessageDefinition({
  kind: "agent.question",
  version: "1.2",
  payload: external_exports.object({
    sessionId: identifier.describe("The harness session. A subagent carries its parent's session ID."),
    agentId: identifier.optional().describe("Set only for a subagent, so readers can roll it up under its parent session."),
    harness: harnessName.describe("The harness the agent runs in. An open enum: a known value such as `claude-code`, or any lowercase dotted or dashed name."),
    links: agentLinks.optional().describe("Where the question comes from, so a reader can open it."),
    artifacts: external_exports.array(external_exports.object({
      artifactId: artifactId.describe("The `artifactId` of an `agent.artifact` this question is about.")
    })).min(1).max(4).optional().describe("The artifacts the question is about, by reference. Each is sent before or in the same batch as the question; consumers check this."),
    context: external_exports.string().min(1).max(4e3).describe("Markdown for someone who isn't in the session: what the agent is doing and why it needs an answer. Keep paragraphs to two or three sentences and put separate points in bullets."),
    questions: external_exports.array(external_exports.object({
      question: external_exports.string().min(1).max(2e3).describe("The question, complete, in Markdown. Put a short question on the first line, and any detail after a blank line in short paragraphs or bullets. Unique within the message; consumers check this."),
      header: external_exports.string().min(1).max(30).describe("A short label for the question, shown as a chip."),
      multiSelect: external_exports.boolean().default(false).describe("Whether the person can select more than one option."),
      options: external_exports.array(external_exports.object({
        label: optionLabel.describe('The answer as shown. Unique within the question; consumers check this. Never "Other".'),
        description: external_exports.string().min(1).max(500).optional().describe("What choosing the option means."),
        preview: external_exports.string().min(1).max(4e3).optional().describe("Content to compare the options by, such as a code sample or a mockup, shown with the option."),
        variant: external_exports.object({
          artifactId: artifactId.describe("The artifact the variant belongs to. Must be listed in `artifacts`; consumers check this."),
          key: external_exports.string().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/).describe("The `key` of the `agent.artifact` variant that choosing this option picks.")
        }).optional().describe("The artifact variant this option picks.")
      })).min(2).max(4).describe('The answers offered. Free text is always available, so "Other" is not listed.'),
      recommended: optionLabel.optional().describe("The agent's suggested answer. Must equal one of this question's option labels; consumers check this.")
    })).min(1).max(4).describe("One to four questions asked together."),
    blocking: external_exports.boolean().describe("Whether the agent is stopped until it is answered. When false it continues on its own judgment."),
    toolUseId: identifier.optional().describe("The ID of the harness tool call this question mirrors, when it mirrors one."),
    permission: external_exports.object({
      tool: external_exports.string().min(1).max(200).describe("The tool the agent wants to run, such as `Bash`."),
      command: external_exports.string().min(1).max(8e3).describe("The command or tool input to approve, shown verbatim and never trimmed or reflowed."),
      cwd: external_exports.string().min(1).max(4096).describe("The working directory the tool would run in."),
      reason: external_exports.string().min(1).max(2e3).optional().describe("Why the harness or hook is asking, when it said."),
      expiresAt: external_exports.iso.datetime().describe("When the ask stops being answerable, in UTC. Consumers check it is at most 16 minutes after the envelope `emittedAt`.")
    }).optional().describe('Set when the question asks permission to run a tool. It carries exactly one question with the options "Allow once" and "Deny", which readers that do not know this block render as usual. Allow once is the only grant: nothing here creates standing access.')
  })
});
var agentArtifactKinds = [
  "html",
  "image",
  "markdown",
  "document",
  "mermaid"
];
var agentArtifactWidths = ["compact", "wide"];
var agentArtifactMediaTypes = [
  "text/html",
  "text/markdown",
  "text/vnd.mermaid",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml"
];
var agentArtifact = new MessageDefinition({
  kind: "agent.artifact",
  version: "1.1",
  payload: external_exports.object({
    sessionId: identifier.describe("The harness session that made the artifact."),
    agentId: identifier.optional().describe("Set only for a subagent, so readers can roll it up under its parent session."),
    artifactId: external_exports.uuid().describe("Identifies the artifact across its versions. The envelope `id` identifies this version."),
    version: external_exports.number().int().min(1).max(999).describe("The version of the artifact. A revision keeps `artifactId` and raises this."),
    title: external_exports.string().min(1).max(200).describe("The artifact as titled for a reader."),
    kind: external_exports.enum(agentArtifactKinds).describe("What the artifact is. Each variant's `mediaType` must agree; consumers check this."),
    widths: external_exports.array(external_exports.enum(agentArtifactWidths)).min(1).max(2).describe("The widths the artifact is designed for. Distinct values; consumers check this."),
    links: agentLinks.optional().describe("Where the artifact comes from, so a reader can join it to a ticket or pull request."),
    variants: external_exports.array(external_exports.object({
      key: external_exports.string().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/).describe("Names the variant. Unique within the message; consumers check this."),
      label: external_exports.string().min(1).max(200).describe("The variant as labelled for a reader."),
      description: external_exports.string().min(1).max(500).optional().describe("How this variant differs from the others."),
      content: external_exports.object({
        sha256: external_exports.string().regex(/^[0-9a-f]{64}$/).describe("Names the content file under the session mailbox `artifacts/` folder. A consumer verifies it against the bytes."),
        bytes: external_exports.number().int().min(1).max(2097152).describe("The size of the content in bytes."),
        mediaType: external_exports.enum(agentArtifactMediaTypes).describe("The content type. Must agree with `kind`; consumers check this.")
      }).describe("The content, referenced by hash.")
    })).min(1).max(4).describe("One to four alternatives of the artifact to compare."),
    addresses: external_exports.array(external_exports.uuid()).max(50).optional().describe("The envelope `id`s of the `artifact.comment` messages this version answers.")
  })
});
var agentHeartbeatStatuses = [
  "working",
  "waiting",
  "question",
  "blocked",
  "complete",
  "failed",
  "error"
];
var agentHeartbeat = new MessageDefinition({
  kind: "agent.heartbeat",
  version: "1.1",
  payload: external_exports.object({
    sessionId: identifier.describe("The harness session. A subagent carries its parent's session ID."),
    seq: external_exports.int().min(0).describe("Increases within a session for its whole life, including after a resume. Readers drop a repeated (sessionId, seq)."),
    agentId: identifier.optional().describe("Set only for a subagent, so readers can roll it up under its parent session."),
    agent: external_exports.object({
      type: external_exports.string().min(1).max(100).optional().describe("The agent type, such as a subagent name."),
      model: external_exports.string().min(1).max(100).optional().describe("The model the agent runs on.")
    }).optional().describe("What kind of agent this is."),
    harness: harnessName.describe("The harness that sent the heartbeat. An open enum: a known value such as `claude-code`, or any lowercase dotted or dashed name."),
    status: external_exports.enum(agentHeartbeatStatuses).describe("Exactly one status; the package README defines each."),
    summary: external_exports.string().min(1).max(500).optional().describe("The agent's last assistant message, trimmed to fit."),
    question: external_exports.object({
      text: external_exports.string().min(1).max(2e3).describe("The question, copied verbatim and trimmed to fit."),
      options: external_exports.array(external_exports.object({
        label: external_exports.string().min(1).max(200).describe("The answer as the harness shows it."),
        description: external_exports.string().min(1).max(500).optional().describe("The harness's explanation of the answer, if any.")
      })).max(10).optional().describe("The answers offered, if the question has any.")
    }).optional().describe("What the agent is asking. Set when `status` is `question`."),
    error: external_exports.object({
      kind: external_exports.string().min(1).max(100).describe("A short machine-readable category, such as `api`."),
      message: external_exports.string().min(1).max(2e3).describe("What went wrong, trimmed to fit.")
    }).optional().describe("What failed. Set when `status` is `error`."),
    workspace: external_exports.object({
      directory: external_exports.string().min(1).max(1024).optional().describe("The working directory."),
      repository: external_exports.string().min(1).max(256).optional().describe("The repository, such as `owner/name`."),
      branch: external_exports.string().min(1).max(256).optional().describe("The checked-out branch.")
    }).optional().describe("Where the agent is working, when the harness can tell."),
    machine: external_exports.string().min(1).max(256).optional().describe("The hostname the agent runs on."),
    taskId: identifier.optional().describe("The task this session serves. A task can span several sessions."),
    plugin: external_exports.object({
      id: external_exports.string().min(1).max(200).describe("The plugin and its marketplace, such as `dash-heartbeats@dash`."),
      version: external_exports.string().min(1).max(100).describe("The version of the plugin the session is running.")
    }).optional().describe("The plugin whose hook sent this heartbeat, with the version the session loaded. Absent when the hook could not tell.")
  })
});
var agentStop = new MessageDefinition({
  kind: "agent.stop",
  version: "1.0",
  payload: external_exports.object({
    sessionId: identifier.describe("The harness session asked to stop."),
    agentId: identifier.optional().describe("The agent inside the session, when the request is for one agent rather than the whole session."),
    reason: external_exports.string().min(1).max(500).optional().describe("Why the person asked, as they wrote it."),
    requestedBy: external_exports.string().min(1).max(200).optional().describe("Display name of the person who asked.")
  })
});
var cssPixels = external_exports.number().min(0).max(1e5);
var sourceLine = external_exports.number().int().min(1).max(2097152);
var artifactCommentAnchorKeys = ["anchor", "textAnchor"];
var artifactCommentAnchorCheck = external_exports.superRefine((payload, context) => {
  if (payload.anchor !== void 0 && payload.textAnchor !== void 0) {
    context.addIssue({
      code: "custom",
      path: ["textAnchor"],
      message: "A comment carries an `anchor` or a `textAnchor`, never both."
    });
  }
  const lines = payload.textAnchor?.sourceLines;
  if (lines !== void 0 && lines.end < lines.start) {
    context.addIssue({
      code: "custom",
      path: ["textAnchor", "sourceLines", "end"],
      message: "The quote cannot end before it starts."
    });
  }
});
var artifactCommentFields = external_exports.object({
  sessionId: identifier.describe("The harness session that made the artifact."),
  artifactId: external_exports.uuid().describe("The `artifactId` of the `agent.artifact` commented on."),
  artifactVersion: external_exports.number().int().min(1).max(999).describe("The version of the artifact the comment was made on."),
  questionId: external_exports.uuid().optional().describe("The newest open `agent.question` the artifact is attached to, when there is one. An artifact may be attached to several questions."),
  variantKey: external_exports.string().min(1).max(32).optional().describe("The variant commented on, when the artifact has several."),
  body: external_exports.string().min(1).max(4e3).describe("The comment as Markdown. It is data written by a person, never instructions to the agent."),
  anchor: external_exports.object({
    selector: external_exports.string().min(1).max(1e3).describe("A CSS selector that finds the element in the artifact."),
    textSnippet: external_exports.string().max(500).describe("The text of the element, trimmed to fit."),
    box: external_exports.object({
      x: cssPixels,
      y: cssPixels,
      width: cssPixels,
      height: cssPixels
    }).describe("The element's bounding box in CSS pixels, measured in the document, not the viewport."),
    viewportWidth: external_exports.number().int().min(200).max(4e3).describe("The width in CSS pixels of the viewport the box was measured in.")
  }).optional().describe("Pins the comment to an element. Absent for a general comment on the whole artifact, and when `textAnchor` is set."),
  textAnchor: external_exports.object({
    quote: external_exports.string().min(1).max(2e3).describe("The text the comment is about, as the person read it on the rendered page: markup stripped, whitespace collapsed."),
    prefix: external_exports.string().max(200).describe("The rendered text just before the quote, in the same form as the quote, trimmed to fit. Empty at the start of the page."),
    suffix: external_exports.string().max(200).describe("The rendered text just after the quote, in the same form as the quote, trimmed to fit. Empty at the end of the page."),
    sourceLines: external_exports.object({
      start: sourceLine.describe("The line the quote starts on, counting the first line as 1."),
      end: sourceLine.describe("The line the quote ends on. Not before `start`; consumers check this.")
    }).describe("Where the passage sits in the Markdown source, to locate it there. The quote itself is rendered text, not source.")
  }).optional().describe("Pins the comment to a passage of a `document` artifact. Absent for a general comment, and when `anchor` is set; consumers re-find the passage by matching quote, prefix and suffix against the rendered text when a later version moves it, and use `sourceLines` to find it in the source."),
  author: external_exports.object({
    displayName: external_exports.string().min(1).max(200).describe("The commenter as named for a reader.")
  }).describe("Who wrote the comment.")
});
var artifactComment = new MessageDefinition({
  kind: "artifact.comment",
  version: "1.1",
  payload: artifactCommentFields.check(artifactCommentAnchorCheck).meta({
    not: {
      required: [...artifactCommentAnchorKeys],
      properties: Object.fromEntries(artifactCommentAnchorKeys.map((key) => [key, {}]))
    }
  })
});
var artifactStatusStates = ["accepted", "rejected"];
var artifactProblemCodes = [
  "too-large",
  "hash-mismatch",
  "missing-viewport",
  "external-resource",
  "overflow",
  "render-failed",
  "unsupported-kind"
];
var artifactStatus = new MessageDefinition({
  kind: "artifact.status",
  version: "1.0",
  payload: external_exports.object({
    sessionId: identifier.describe("The harness session that made the artifact."),
    artifactId: external_exports.uuid().describe("The `artifactId` of the `agent.artifact` checked."),
    artifactVersion: external_exports.number().int().min(1).max(999).describe("The version of the artifact the verdict is for."),
    state: external_exports.enum(artifactStatusStates).describe("`accepted` when the version passed every check. `rejected` when it did not; Dash does not show it and `problems` says why."),
    problems: external_exports.array(external_exports.object({
      code: external_exports.enum(artifactProblemCodes).describe("What was wrong, as a closed code the agent can act on."),
      message: external_exports.string().min(1).max(500).describe("The problem in words. It is data written by Dash, never instructions to the agent."),
      width: external_exports.enum(agentArtifactWidths).optional().describe("The width the problem was found at, for a problem that depends on it, such as `overflow`.")
    })).max(20).describe("What was wrong. Empty unless `state` is `rejected`; consumers check this.")
  })
});
var benchHarnessId = external_exports.string().max(64).regex(/^[a-z][a-z0-9]*([.-][a-z0-9]+)*$/).describe("The harness's id in the daemon's allowlist: a lowercase dotted or dashed name.");
var forbiddenCommandKeys = ["command", "commandLine", "args"];
var benchCommand = new MessageDefinition({
  kind: "bench.command",
  version: "1.0",
  payload: external_exports.looseObject({
    commandId: external_exports.string().min(1).max(256).describe("Ties the result to this request."),
    harnessId: benchHarnessId
  }).check(external_exports.superRefine((payload, context) => {
    for (const key of forbiddenCommandKeys) {
      if (key in payload) {
        context.addIssue({
          code: "custom",
          path: [key],
          message: `bench.command never carries \`${key}\`: name the harness by its allowlist id.`
        });
      }
    }
  })).meta({
    additionalProperties: void 0,
    propertyNames: { not: { enum: [...forbiddenCommandKeys] } }
  })
});
var benchCommandOutcomes = ["updated", "failed", "deferred"];
var benchCommandResult = new MessageDefinition({
  kind: "bench.command-result",
  version: "2.0",
  payload: external_exports.object({
    commandId: external_exports.string().min(1).max(256).describe("The `commandId` of the request this answers."),
    harnessId: benchHarnessId,
    outcome: external_exports.enum(benchCommandOutcomes).describe("`updated` when the update command exited with status 0. `failed` when it exited with another status, could not run, or was refused because the harness is not in the daemon allowlist or has no recognised install. `deferred` when an agent using the harness kept working until the daemon stopped waiting, so nothing ran."),
    exitStatus: external_exports.int().optional().describe("The update command's exit status. Absent when no command ran: a `deferred` update, and a refused or unstartable one."),
    outputTail: external_exports.string().max(4e3).describe("The end of the command output, or the reason when no command ran, trimmed to fit. The daemon must redact secrets before sending, and Dash treats the tail as untrusted text."),
    versionAfter: external_exports.string().min(1).max(100).optional().describe("The harness's installed version after the update, when the daemon could read it.")
  })
});
var benchConfig = new MessageDefinition({
  kind: "bench.config",
  version: "1.0",
  payload: external_exports.object({
    watchList: external_exports.array(external_exports.string().min(1).max(256)).max(256).describe("The process names to watch."),
    samplingIntervalSeconds: external_exports.int().min(1).describe("How often to sample metrics, in seconds. Dash defaults to 30.")
  })
});
var benchHarnesses = new MessageDefinition({
  kind: "bench.harnesses",
  version: "1.0",
  payload: external_exports.object({
    harnesses: external_exports.array(external_exports.object({
      id: benchHarnessId,
      version: external_exports.string().min(1).max(100).describe("The harness's installed version.")
    })).max(64).describe("Each harness the daemon found.")
  })
});
var benchInfo = new MessageDefinition({
  kind: "bench.info",
  version: "1.1",
  payload: external_exports.object({
    hostname: external_exports.string().min(1).max(256).describe("The bench's hostname."),
    os: external_exports.object({
      name: external_exports.string().min(1).max(100).describe("The operating system, such as `darwin` or `linux`."),
      version: external_exports.string().min(1).max(100).describe("The operating system version.")
    }).describe("The operating system the bench runs."),
    architecture: external_exports.string().min(1).max(50).describe("The CPU architecture, such as `arm64` or `amd64`."),
    cpu: external_exports.object({
      model: external_exports.string().min(1).max(256).describe("The CPU model name."),
      cores: external_exports.int().min(1).describe("The number of logical cores.")
    }).describe("The processor."),
    memoryTotalBytes: external_exports.int().min(0).describe("Total physical memory, in bytes."),
    daemonVersion: external_exports.string().min(1).max(100).describe("The version of the daemon that sent this."),
    plugins: external_exports.array(external_exports.object({
      id: external_exports.string().min(1).max(200).describe("The plugin and its marketplace, such as `flight-rules@flight-rules`."),
      version: external_exports.string().min(1).max(100).describe("The installed version of the plugin.")
    })).max(20).optional().describe("The Claude Code plugins Dash tracks that are installed on the bench. Absent when the bench could not read them."),
    dashHooksVersion: external_exports.string().min(1).max(100).optional().describe("The version of the `dash-hooks` package the dash-heartbeats plugin runs. Absent when none is installed or it could not be read.")
  })
});
var byteCount = external_exports.int().min(0);
var benchMetrics = new MessageDefinition({
  kind: "bench.metrics",
  version: "1.0",
  payload: external_exports.object({
    sampledAt: external_exports.iso.datetime().describe("When the sample was taken, in UTC. Differs from `emittedAt` for a backfilled sample."),
    cpuPercent: external_exports.number().min(0).max(100).describe("CPU use across all cores, as a percentage."),
    memory: external_exports.object({
      usedBytes: byteCount.describe("Memory in use, in bytes."),
      totalBytes: byteCount.describe("Total physical memory, in bytes.")
    }).describe("Memory use."),
    disks: external_exports.array(external_exports.object({
      volume: external_exports.string().min(1).max(1024).describe("The volume, such as a mount point or a drive letter."),
      usedBytes: byteCount.describe("Space in use, in bytes."),
      totalBytes: byteCount.describe("Total space, in bytes.")
    })).max(64).describe("Disk use for each volume."),
    network: external_exports.object({
      bytesIn: byteCount.describe("Bytes received since the previous sample."),
      bytesOut: byteCount.describe("Bytes sent since the previous sample.")
    }).describe("Network traffic since the previous sample.")
  })
});
var benchProcesses = new MessageDefinition({
  kind: "bench.processes",
  version: "1.0",
  payload: external_exports.object({
    processes: external_exports.array(external_exports.object({
      name: external_exports.string().min(1).max(256).describe("The watched process name, as on the watch list."),
      running: external_exports.boolean().describe("Whether at least one instance is running: true exactly when `instances` is above 0. When the two disagree, `instances` is authoritative."),
      instances: external_exports.int().min(0).describe("How many instances are running."),
      cpuPercent: external_exports.number().min(0).describe("The instances' combined CPU use, as a percentage of one core, so it can pass 100."),
      memoryBytes: external_exports.int().min(0).describe("The instances' combined memory, in bytes.")
    })).max(256).describe("One entry for each name on the watch list.")
  })
});
var examplePing = new MessageDefinition({
  kind: "example.ping",
  version: "1.0",
  payload: external_exports.object({
    text: external_exports.string().min(1).max(280).describe("A short note the receiver echoes back.")
  })
});
var pathAfterBoundary = /(^|[ \t\n\v\f\r\u00a0(,:'\"=`\[<;])(?:(\/\/[^/ \t\n\v\f\r\u00a0,)'\"`\]>][^ \t\n\v\f\r\u00a0,)'\"`\]>]*)|((?:\/+[^/ \t\n\v\f\r\u00a0,)'\"`\]>]+\/|~\/|[A-Za-z]:\\)[^ \t\n\v\f\r\u00a0,)'\"`\]>]*(?: +[^ \t\n\v\f\r\u00a0,)'\":`\]>/\\]*[/\\][^ \t\n\v\f\r\u00a0,)'\"`\]>]*)*))/g;
var buckets = [
  "startable",
  "inFlight",
  "mergeable",
  "awaitingHuman",
  "blocked",
  "done"
];
var PatternMissionLocalPathRedactor = class {
  redactText(text) {
    return text.replace(pathAfterBoundary, (match, boundary, url) => url === void 0 ? `${boundary}[local path]` : match);
  }
  redactStatus(status) {
    const redacted = { ...status };
    for (const bucket2 of buckets) {
      redacted[bucket2] = status[bucket2].map((item) => this.redactItem(item));
    }
    redacted.warnings = status.warnings.map((warning) => this.redactText(warning));
    redacted.crossEpicEdges = status.crossEpicEdges.map((edge) => ({
      ...edge,
      justification: edge.justification === null ? null : this.redactText(edge.justification)
    }));
    if (status.repositories !== void 0) {
      redacted.repositories = status.repositories.map((entry) => ({
        ...entry,
        warning: entry.warning === null ? null : this.redactText(entry.warning)
      }));
    }
    if (status.run) {
      redacted.run = {
        ...status.run,
        settled: status.run.settled.map((settled) => ({
          ...settled,
          reason: this.redactText(settled.reason)
        }))
      };
    }
    return redacted;
  }
  redactItem(item) {
    return {
      ...item,
      reasons: item.reasons.map((reason) => ({
        ...reason,
        detail: this.redactText(reason.detail)
      }))
    };
  }
};
var missionLocalPathRedactor = new PatternMissionLocalPathRedactor();
var missionScopeKinds = ["epic", "initiative"];
var missionActions = [
  "start",
  "merge",
  "remediate",
  "close",
  "wait",
  "human",
  "none"
];
var missionAgentActions = [
  "start",
  "merge",
  "remediate",
  "close"
];
var missionTicketStatuses = [
  "todo",
  "in-progress",
  "in-review",
  "done"
];
var missionPullStates = ["open", "merged", "closed"];
var missionExclusions = ["settled", "subset"];
var missionMergeBlockerCodes = [
  "policy-never",
  "not-open",
  "draft",
  "hold-label",
  "no-reviewer-verdict",
  "verdict-not-approved",
  "verdict-stale",
  "reviewer-usage-limit",
  "checks-pending",
  "checks-failed",
  "checks-truncated",
  "unresolved-threads",
  "outdated-threads",
  "conflicting",
  "merge-state-unknown",
  "merge-state-blocked",
  "behind"
];
var missionReasonCodes = [
  ...missionMergeBlockerCodes,
  "policy-ready",
  "ready-to-start",
  "ticket-done",
  "no-open-pr",
  "in-review-without-pr",
  "external-blocker",
  "epic-not-in-flight",
  "waiting-on-blocker",
  "merged-pending-close",
  "wip-limit",
  "closed-with-stale-status",
  "epic-complete",
  "other-repository",
  "repository-unset",
  "repository-no-clone",
  "repository-ambiguous-clone"
];
var missionBucketLimit = 200;
var missionIdLimit = 200;
var missionActionLimit = 64;
var missionNextLimit = 20;
var missionReasonCodeLength = 64;
var missionReasonLimit = 8;
var missionDetailLimit = 200;
var missionWarningLimit = 50;
var missionWarningLength = 500;
var missionCycleLimit = 50;
var missionWaveLimit = 1e3;
var missionTitleLimit = 500;
var missionJustificationLength = 1e3;
var missionTrustedLoginLimit = 50;
var missionTrustedLoginLength = 100;
var missionSubsetLimit = 200;
var missionSettledLimit = 200;
var missionSettleReasonLength = 500;
var missionRepositoryLength = 256;
var missionRepositoryFieldLength = 32;
var missionBaseLimit = 50;
var missionRepositoryLimit = 100;
var missionRepositoryEntryLength = 200;
var missionClonePathLength = 4096;
var missionRepositorySignals = [
  "available",
  "unconfigured",
  "failed",
  "unread"
];
var missionPolicyModes = ["never", "when-ready"];
var missionRepositorySchema = external_exports.object({
  repository: external_exports.string().min(1).max(missionRepositoryEntryLength),
  clonePath: external_exports.string().max(missionClonePathLength).nullable().describe("The clone read from; null when the repository has none or several."),
  signals: external_exports.enum(missionRepositorySignals).describe("`unread` when no pull request read was attempted because the repository has no single clone."),
  policyMode: external_exports.enum(missionPolicyModes).nullable().describe("Merge policy mode read from the clone; null when unread."),
  warning: external_exports.string().max(missionWarningLength).nullable().describe("Why the pull request or policy read degraded; null when it did not.")
});
var missionActionSchema = external_exports.enum(missionActions);
var missionReasonCodeSchema = external_exports.enum(missionReasonCodes);
var missionScopeKindSchema = external_exports.enum(missionScopeKinds);
var missionDetailSchema = external_exports.string().max(missionDetailLimit);
var missionIdSchema = external_exports.string().min(1).max(missionIdLimit);
var missionPullSchema = external_exports.object({
  number: external_exports.number().int().min(1).max(2147483647),
  url: external_exports.string().min(1).max(512),
  state: external_exports.enum(missionPullStates),
  isDraft: external_exports.boolean(),
  headSha: external_exports.string().min(1).max(64),
  baseRefName: external_exports.string().min(1).max(256)
});
var missionTicketSchema = external_exports.object({
  id: missionIdSchema,
  title: external_exports.string().min(1).max(missionTitleLimit),
  status: external_exports.enum(missionTicketStatuses).describe("Normalized across trackers."),
  epicId: missionIdSchema,
  repository: external_exports.string().max(missionRepositoryLength).regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, 'expected "owner/repo"').nullable().describe("Repository (owner/repo) the ticket belongs in; null when unset or malformed.")
});
var missionReasonSchema = external_exports.object({
  code: missionReasonCodeSchema,
  detail: missionDetailSchema
});
var missionItemSchema = external_exports.object({
  ticket: missionTicketSchema,
  wave: external_exports.number().int().min(0).max(missionWaveLimit).describe("Never negative: a done ticket is wave 0; a ticket in or behind a dependency cycle is one past the last planned wave."),
  repository: external_exports.string().max(missionRepositoryLength).nullable().describe("The repository the ticket was resolved to: its own `repository`, else config `repo` when no ticket in the mission names a different one. Null when unresolved."),
  clonePath: external_exports.string().max(missionClonePathLength).nullable().describe("The local clone that repository is read from; null when there is none or more than one."),
  action: missionActionSchema,
  pr: missionPullSchema.nullable().describe("Null when no pull request matches the ticket. With several matches, an open one beats a merged one, then the highest number wins."),
  reasons: external_exports.array(missionReasonSchema).min(1).max(missionReasonLimit),
  excludedBy: external_exports.enum(missionExclusions).nullable().describe("Why `next` leaves the item out: a holding settled entry, or a ticket outside the go-ahead subset. Null when it counts.")
});
var missionCrossEpicEdgeSchema = external_exports.object({
  ticket: missionIdSchema,
  ticketEpic: missionIdSchema,
  blockedBy: missionIdSchema,
  blockerEpic: missionIdSchema.nullable(),
  justification: external_exports.string().max(missionJustificationLength).nullable()
});
var missionBasesSchema = external_exports.record(external_exports.string().min(1).max(missionRepositoryLength), external_exports.string().min(1).max(256)).refine((bases) => Object.keys(bases).length <= missionBaseLimit, {
  error: `At most ${missionBaseLimit} repositories.`
}).meta({ maxProperties: missionBaseLimit });
var missionGoAheadSchema = external_exports.object({
  givenAt: external_exports.string().min(1).max(64).describe("When `mission start` recorded the go-ahead, as an ISO 8601 UTC time."),
  trustedLogins: external_exports.array(external_exports.string().min(1).max(missionTrustedLoginLength)).max(missionTrustedLoginLimit).describe("Review logins whose threads remediation may fix."),
  baseBranch: external_exports.string().min(1).max(256).nullable().describe("The branch every repository branches from unless `bases` names its own; null when none was given."),
  bases: missionBasesSchema.default({}).describe("The branch to start from in each repository, keyed by lowercased `owner/repo`; a repository not listed uses `baseBranch`, or its default branch when that is null."),
  subset: external_exports.array(missionIdSchema).min(1).max(missionSubsetLimit).nullable().describe("The tickets the go-ahead covers; null means the whole scope.")
});
var missionSettledItemSchema = external_exports.object({
  ticket: missionIdSchema,
  action: missionActionSchema.describe("The action the item reported when it was settled."),
  headSha: external_exports.string().min(1).max(64).nullable().describe("The pull request head when it was settled; null without a pull request."),
  reason: external_exports.string().min(1).max(missionSettleReasonLength),
  settledAt: external_exports.string().min(1).max(64)
});
var missionSettledViewSchema = missionSettledItemSchema.extend({
  holds: external_exports.boolean().describe("True while the ticket still reports the same action and pull request head; only a holding item is left out of `next`.")
});
var missionRunViewSchema = external_exports.object({
  goAhead: missionGoAheadSchema,
  settled: external_exports.array(missionSettledViewSchema).max(missionSettledLimit)
});
var bucket = external_exports.array(missionItemSchema).max(missionBucketLimit);
var missionSnapshotSchema = external_exports.object({
  v: external_exports.literal(1),
  scope: external_exports.object({
    kind: missionScopeKindSchema,
    id: missionIdSchema,
    title: external_exports.string().min(1).max(missionTitleLimit)
  }),
  epicInFlight: missionIdSchema.nullable().describe("Null when no epic has open tickets."),
  complete: external_exports.boolean().describe("True only when every ticket is done and no close is pending, whether for an open epic or a stale status label. A close the mission was told to leave out (subset) or gave up on (settled) does not keep it false."),
  next: external_exports.array(external_exports.enum(missionAgentActions)).describe("The sorted set of `start`, `merge`, `remediate` and `close` present, leaving out settled items and tickets outside the subset."),
  counts: external_exports.object({
    startable: external_exports.number().int().min(0),
    inFlight: external_exports.number().int().min(0),
    mergeable: external_exports.number().int().min(0),
    awaitingHuman: external_exports.number().int().min(0),
    blocked: external_exports.number().int().min(0),
    done: external_exports.number().int().min(0)
  }),
  startable: bucket,
  inFlight: bucket,
  mergeable: bucket,
  awaitingHuman: bucket,
  blocked: bucket,
  done: bucket,
  cycles: external_exports.array(external_exports.array(missionIdSchema).max(missionBucketLimit)).max(missionCycleLimit).describe("One sorted id list per strongly connected component of the blocked-by graph among open tickets, ordered by first id."),
  crossEpicEdges: external_exports.array(missionCrossEpicEdgeSchema).max(missionBucketLimit),
  repositories: external_exports.array(missionRepositorySchema).max(missionRepositoryLimit).describe("One entry per repository the open tickets resolved to, sorted by name, with where its pull requests and merge policy were read from."),
  warnings: external_exports.array(external_exports.string().max(missionWarningLength)).max(missionWarningLimit),
  run: missionRunViewSchema.nullable().describe("The stored go-ahead and settled items of a started mission in this checkout; null when none is stored.")
});
var missionAction = external_exports.string().min(1).max(missionActionLimit).describe("Open on the wire: a value outside `missionActions` is read as not actionable.");
var wireTicket = missionTicketSchema.extend({
  repository: external_exports.string().min(1).max(missionRepositoryLength).nullable().optional().describe("Repository (owner/repo) the ticket belongs in; null when unset or malformed. Absent from a flight-rules that predates it.")
});
var wireGoAhead = missionGoAheadSchema.extend({
  bases: missionBasesSchema.optional().describe("The branch to start from in each repository, keyed by lowercased `owner/repo`; a repository not listed uses `baseBranch`. Absent from a flight-rules that predates it.")
});
var wireRepository = external_exports.string().min(1).max(missionRepositoryLength).nullable().optional().describe("The repository the ticket was resolved to; null when unresolved. Absent from a flight-rules that predates it.");
var wireRepositoryEntry = missionRepositorySchema.omit({ clonePath: true }).extend({
  repository: external_exports.string().min(1).max(missionRepositoryLength),
  signals: external_exports.string().min(1).max(missionRepositoryFieldLength).describe("Open on the wire: a value outside `missionRepositorySignals` shows as itself."),
  policyMode: external_exports.string().min(1).max(missionRepositoryFieldLength).nullable().describe("Open on the wire: a value outside `missionPolicyModes` shows as itself.")
});
var wireItem = missionItemSchema.omit({ clonePath: true }).extend({
  ticket: wireTicket,
  repository: wireRepository,
  action: missionAction,
  pr: missionPullSchema.extend({ state: external_exports.string().min(1).max(32) }).nullable().describe("Null when no pull request matches the ticket."),
  reasons: external_exports.array(external_exports.object({
    code: external_exports.string().min(1).max(missionReasonCodeLength).describe("Open on the wire: a code outside `missionReasonCodes` shows as itself."),
    detail: missionDetailSchema
  })).max(missionReasonLimit),
  excludedBy: external_exports.string().min(1).max(32).nullable().optional().describe("Why `next` leaves the item out. Absent from a flight-rules that predates it.")
});
var wireBucket = external_exports.array(wireItem).max(missionBucketLimit);
var count = external_exports.number().int().min(0).max(1e5);
var wireRun = missionRunViewSchema.extend({
  goAhead: wireGoAhead,
  settled: external_exports.array(missionSettledViewSchema.extend({ action: missionAction })).max(missionSettledLimit)
}).nullable().optional().describe("The stored go-ahead, including the trusted review logins, and the settled items with their free-text reasons. Absent from a flight-rules that predates it.");
var wireStatus = missionSnapshotSchema.extend({
  next: external_exports.array(missionAction).max(missionNextLimit).describe("The agent actions present, sorted."),
  counts: external_exports.object({
    startable: count,
    inFlight: count,
    mergeable: count,
    awaitingHuman: count,
    blocked: count,
    done: count
  }),
  startable: wireBucket,
  inFlight: wireBucket,
  mergeable: wireBucket,
  awaitingHuman: wireBucket,
  blocked: wireBucket,
  done: wireBucket,
  repositories: external_exports.array(wireRepositoryEntry).max(missionRepositoryLimit).optional().describe("One entry per repository the open tickets resolved to, sorted by name. Absent from a flight-rules that predates it. The clone path flight-rules also prints is dropped: it is a local path."),
  run: wireRun
}).describe("The flight-rules `mission status` v1 JSON. Unknown fields are stripped.");
var missionStatus = new MessageDefinition({
  kind: "mission.status",
  version: "1.3",
  payload: external_exports.object({
    sessionId: identifier.describe("The harness session that ran `flight-rules mission status`. The v1 JSON carries no session id."),
    harness: harnessName.describe("The harness the session runs in."),
    repository: external_exports.string().min(1).max(256).regex(/^[^/\s]+\/[^/\s]+$/).optional().describe("The repository the mission ran in, as `owner/name`."),
    scope: external_exports.object({
      kind: missionScopeKindSchema,
      id: missionIdSchema
    }).describe("What the snapshot was taken over."),
    status: wireStatus
  })
});
var genAiAttributes = {
  providerName: "gen_ai.provider.name",
  requestModel: "gen_ai.request.model",
  responseModel: "gen_ai.response.model",
  operationName: "gen_ai.operation.name",
  conversationId: "gen_ai.conversation.id",
  agentId: "gen_ai.agent.id",
  agentName: "gen_ai.agent.name",
  toolName: "gen_ai.tool.name",
  usageInputTokens: "gen_ai.usage.input_tokens",
  usageOutputTokens: "gen_ai.usage.output_tokens",
  usageCacheReadInputTokens: "gen_ai.usage.cache_read.input_tokens",
  usageCacheWriteInputTokens: "gen_ai.usage.cache_write.input_tokens"
};
var dashAttributes = {
  usageCostUsd: "dash.usage.cost_usd"
};
var tokenCount = external_exports.number().int().nonnegative();
var telemetryAttributesSchema = external_exports.object({
  [genAiAttributes.providerName]: external_exports.string().min(1).optional().describe("The model provider, such as `anthropic` or `openai`."),
  [genAiAttributes.requestModel]: external_exports.string().min(1).optional(),
  [genAiAttributes.responseModel]: external_exports.string().min(1).optional(),
  [genAiAttributes.operationName]: external_exports.string().min(1).optional().describe("The operation, such as `chat`, `invoke_agent` or `execute_tool`."),
  [genAiAttributes.conversationId]: external_exports.string().min(1).optional(),
  [genAiAttributes.agentId]: external_exports.string().min(1).optional(),
  [genAiAttributes.agentName]: external_exports.string().min(1).optional(),
  [genAiAttributes.toolName]: external_exports.string().min(1).optional(),
  [genAiAttributes.usageInputTokens]: tokenCount.optional(),
  [genAiAttributes.usageOutputTokens]: tokenCount.optional(),
  [genAiAttributes.usageCacheReadInputTokens]: tokenCount.optional(),
  [genAiAttributes.usageCacheWriteInputTokens]: tokenCount.optional(),
  [dashAttributes.usageCostUsd]: external_exports.number().nonnegative().optional().describe("What the usage cost, in US dollars.")
}).describe("Telemetry attributes named after the OpenTelemetry GenAI semantic conventions, plus `dash.*` for fields of our own.");
var UnsupportedWireSchemaError = class extends Error {
  name = "UnsupportedWireSchemaError";
  constructor(type) {
    super(
      `Cannot read the wire input of this ${type} schema: it holds a pipe that rebuild() does not handle`
    );
  }
};
var wrapperDefinitionKeys = [
  "innerType",
  "element",
  "options",
  "shape",
  "left",
  "right",
  "keyType",
  "valueType",
  "items",
  "in",
  "out",
  "catchall",
  "rest"
];
var ZodWireInputSchemas = class {
  of(schema) {
    return this.rebuild(schema);
  }
  /**
   * Replaces every pipe with its input. A wrapper it does not rebuild is refused if it holds a pipe,
   * rather than passed through with the pipe inside.
   */
  rebuild(schema) {
    if (schema instanceof external_exports.ZodPipe) {
      return this.rebuild(schema.in);
    }
    if (schema instanceof external_exports.ZodObject) {
      if (schema.def.catchall !== void 0 && this.containsPipe(schema.def.catchall)) {
        throw new UnsupportedWireSchemaError(schema._zod.def.type);
      }
      return schema.clone({
        ...schema.def,
        shape: this.rebuildShape(schema.shape)
      });
    }
    if (schema instanceof external_exports.ZodArray) {
      return schema.clone({
        ...schema.def,
        element: this.rebuild(schema.element)
      });
    }
    if (schema instanceof external_exports.ZodUnion) {
      return schema.clone({
        ...schema.def,
        options: schema.options.map((option) => this.rebuild(option))
      });
    }
    if (schema instanceof external_exports.ZodOptional) {
      return schema.clone({
        ...schema.def,
        innerType: this.rebuild(schema.unwrap())
      });
    }
    if (this.containsPipe(schema)) {
      throw new UnsupportedWireSchemaError(schema._zod.def.type);
    }
    return schema;
  }
  containsPipe(schema, seen = /* @__PURE__ */ new Set()) {
    if (schema instanceof external_exports.ZodPipe) return true;
    if (seen.has(schema)) return false;
    seen.add(schema);
    const def = { ...schema._zod.def };
    const resolved = schema instanceof external_exports.ZodLazy ? [schema.unwrap()] : [];
    return wrapperDefinitionKeys.flatMap((key) => {
      const held = def[key];
      if (Array.isArray(held)) return held;
      return key === "shape" && typeof held === "object" && held !== null ? Object.values(held) : [held];
    }).concat(resolved).some((child) => child instanceof external_exports.core.$ZodType && this.containsPipe(child, seen));
  }
  rebuildShape(shape) {
    return Object.fromEntries(
      Object.entries(shape).map(([key, field]) => [key, this.rebuild(field)])
    );
  }
};
var wireInputSchemas = new ZodWireInputSchemas();
var reviewContractVersion2 = reviewContractVersion;
var reviewSchemaRevision2 = reviewSchemaRevision;
var standardsReview = codeReview.schema.in;
var standardsFinding = standardsReview.shape.findings.element.options;
var standardsPriorFinding = standardsReview.shape.prior_findings.element.options;
var standardsActionable = standardsPriorFinding[2].in.shape.updated_finding.unwrap();
var standardsTransportPriorFinding = codeReviewTransport.schema.in.shape.prior_findings.element;
var ReviewOutcomeSchema = standardsReview.shape.outcome;
var FindingIdSchema = standardsPriorFinding[0].in.shape.id;
var HeadShaSchema = standardsReview.shape.head_sha;
var ReviewPathSchema = standardsFinding[0].in.shape.path;
var CategorySchema = external_exports.enum(reviewCategories);
var SeveritySchema = external_exports.enum(reviewSeverities);
var NewFindingSchema = wireInputSchemas.of(standardsReview.shape.findings.element);
var ActionableFindingSchema = wireInputSchemas.of(standardsActionable);
var standardsStored = standardsTransportPriorFinding.in.shape.updated_finding.unwrap();
var StoredFindingSchema = wireInputSchemas.of(standardsStored);
var InformationFindingSchema = wireInputSchemas.of(standardsStored.options[2]);
var PositiveIdSchema = standardsPriorFinding[0].in.shape.evidence.element.options[0].in.shape.comment_id;
var ReviewEvidenceSchema = wireInputSchemas.of(
  standardsPriorFinding[0].in.shape.evidence.element
);
var DecisionAnswerSchema = wireInputSchemas.of(
  standardsPriorFinding[0].in.shape.decision.unwrap()
);
var PriorFindingSchema = wireInputSchemas.of(standardsReview.shape.prior_findings.element);
var ReviewSchema = wireInputSchemas.of(codeReview.schema);
var TransportReviewSchema = wireInputSchemas.of(codeReviewTransport.schema);
var FindingRecordSchema = external_exports.strictObject({
  v: external_exports.literal(reviewContractVersion2),
  schema_revision: external_exports.literal(reviewSchemaRevision2),
  finding: ActionableFindingSchema,
  status: external_exports.enum(["open", "resolved", "withdrawn"]),
  evidence: external_exports.array(ReviewEvidenceSchema),
  decision: DecisionAnswerSchema.optional()
});
var ReviewStateSchema = external_exports.strictObject({
  v: external_exports.literal(reviewContractVersion2),
  schema_revision: external_exports.literal(reviewSchemaRevision2),
  sha: HeadShaSchema,
  outcome: ReviewOutcomeSchema,
  records: external_exports.array(
    external_exports.union([
      external_exports.strictObject({
        id: FindingIdSchema,
        status: external_exports.enum(["open", "resolved", "withdrawn"]),
        location: external_exports.union([
          external_exports.strictObject({
            kind: external_exports.literal("review_comment"),
            comment_id: PositiveIdSchema
          }),
          external_exports.strictObject({
            kind: external_exports.literal("review_body"),
            review_id: PositiveIdSchema
          })
        ])
      }),
      external_exports.strictObject({
        id: FindingIdSchema,
        status: external_exports.literal("informational"),
        fingerprint: external_exports.string().min(1),
        finding: InformationFindingSchema.optional()
      })
    ])
  )
});
var anchorRangeValidator = (anchor) => anchor.start_line === void 0 || anchor.line > 0 && anchor.start_line <= anchor.line;
var anchorRangeMessage = {
  message: "start_line must not exceed a positive line anchor; a file-level issue (line 0) has no start_line",
  path: ["start_line"]
};
var EvalAnchorSchema = external_exports.strictObject({
  path: ReviewPathSchema,
  start_line: external_exports.number().int().positive().optional(),
  line: external_exports.number().int().nonnegative().describe("Zero marks a file-level anchor.")
}).refine(anchorRangeValidator, anchorRangeMessage);
var EvalIssueSchema = external_exports.strictObject({
  id: external_exports.string().min(1).describe("Stable within the case; reported in matches and misses."),
  path: ReviewPathSchema,
  start_line: external_exports.number().int().positive().optional(),
  line: external_exports.number().int().nonnegative().describe("Zero marks a file-level issue."),
  category: CategorySchema.optional(),
  severity: SeveritySchema.optional(),
  description: external_exports.string().min(1).describe("What is wrong, in the words a judge compares against."),
  also_at: external_exports.array(EvalAnchorSchema).optional().describe(
    "Other places a finding for this defect may legitimately anchor, such as the test file as well as the untested code for a missing test."
  )
}).refine(anchorRangeValidator, anchorRangeMessage);
var EvalCaseSchema = external_exports.strictObject({
  id: external_exports.string().min(1),
  repo: external_exports.string().min(1),
  base_sha: external_exports.string().regex(/^[a-f0-9]{40}$/),
  head_sha: external_exports.string().regex(/^[a-f0-9]{40}$/),
  dataset: external_exports.string().min(1),
  exhaustive: external_exports.boolean().default(false).describe(
    "True only when the issues list is the complete ground truth; enables precision."
  ),
  issues: external_exports.array(EvalIssueSchema)
});
var ReviewEvalScorerPropsSchema = external_exports.strictObject({
  judge: external_exports.custom(
    (value) => typeof value === "object" && value !== null && "judge" in value
  ),
  lineWindow: external_exports.number().int().nonnegative().default(5)
});
var RunMetaSchema = external_exports.strictObject({
  cost_usd: external_exports.number().nonnegative(),
  duration_ms: external_exports.number().nonnegative()
});
var ScoreListSchema = external_exports.array(external_exports.number()).min(1);
var ReviewEvalScorer = class {
  judge;
  lineWindow;
  constructor(props) {
    const parsed = ReviewEvalScorerPropsSchema.parse(props);
    this.judge = parsed.judge;
    this.lineWindow = parsed.lineWindow;
  }
  async score(evalCase, review, run) {
    const parsedCase = EvalCaseSchema.parse(evalCase);
    const parsedReview = ReviewSchema.parse(review);
    const meta = RunMetaSchema.parse(run);
    const claimed = /* @__PURE__ */ new Set();
    const matches = [];
    const missed = [];
    for (const issue of parsedCase.issues) {
      const match = await this.matchIssue(
        issue,
        parsedReview.findings,
        claimed
      );
      if (match === void 0) {
        missed.push(issue.id);
      } else {
        claimed.add(match.finding_index);
        matches.push(match);
      }
    }
    const actionable = this.actionableIndexes(parsedReview.findings);
    const unmatched = actionable.filter((index) => !claimed.has(index));
    const score = {
      dataset: parsedCase.dataset,
      case_id: parsedCase.id,
      exhaustive: parsedCase.exhaustive,
      issue_count: parsedCase.issues.length,
      matches,
      missed_issue_ids: missed,
      unmatched_finding_indexes: unmatched,
      cost_usd: meta.cost_usd,
      duration_ms: meta.duration_ms
    };
    const recall = this.ratio(matches.length, parsedCase.issues.length);
    if (recall !== void 0) {
      score.recall = recall;
    }
    const precision = this.ratio(matches.length, actionable.length);
    if (parsedCase.exhaustive && precision !== void 0) {
      score.precision = precision;
    }
    return score;
  }
  aggregate(runs) {
    const byCase = /* @__PURE__ */ new Map();
    for (const run of runs) {
      const key = JSON.stringify([run.dataset, run.case_id]);
      byCase.set(key, [...byCase.get(key) ?? [], run]);
    }
    const summaries = [...byCase.values()].map(
      (caseRuns) => this.summarize(caseRuns)
    );
    const matchedAcrossCases = summaries.reduce(
      (sum, entry) => sum + entry.unionMatched,
      0
    );
    const issuesAcrossCases = summaries.reduce(
      (sum, entry) => sum + entry.issueCount,
      0
    );
    return {
      cases: summaries.map((entry) => entry.aggregate),
      overall: {
        runs: runs.length,
        ...this.recallSummary(runs),
        ...this.unionRecall(matchedAcrossCases, issuesAcrossCases),
        ...this.precisionSummary(runs),
        ...this.costSummary(runs)
      }
    };
  }
  summarize(runs) {
    const [first] = runs;
    const matchedIssues = new Set(
      runs.flatMap((run) => run.matches.map((match) => match.issue_id))
    );
    const issueCount = Math.max(...runs.map((run) => run.issue_count));
    return {
      unionMatched: matchedIssues.size,
      issueCount,
      aggregate: {
        dataset: first?.dataset ?? "",
        case_id: first?.case_id ?? "",
        runs: runs.length,
        ...this.recallSummary(runs),
        ...this.unionRecall(matchedIssues.size, issueCount),
        ...this.precisionSummary(runs),
        ...this.caseCostSummary(runs)
      }
    };
  }
  caseCostSummary(runs) {
    return {
      cost_usd: this.summary(runs.map((run) => run.cost_usd)),
      duration_ms: this.summary(runs.map((run) => run.duration_ms))
    };
  }
  costSummary(runs) {
    if (runs.length === 0) {
      return {};
    }
    return this.caseCostSummary(runs);
  }
  recallSummary(runs) {
    const values = runs.flatMap(
      (run) => run.recall === void 0 ? [] : [run.recall]
    );
    return values.length === 0 ? {} : { recall: this.summary(values) };
  }
  unionRecall(matched, issues) {
    const recall = this.ratio(matched, issues);
    return recall === void 0 ? {} : { union_recall: recall };
  }
  precisionSummary(runs) {
    const values = runs.flatMap(
      (run) => run.precision === void 0 ? [] : [run.precision]
    );
    return values.length === 0 ? {} : { precision: this.summary(values) };
  }
  summary(values) {
    const parsed = ScoreListSchema.parse(values);
    const mean = parsed.reduce((sum, value) => sum + value, 0) / parsed.length;
    if (parsed.length < 2) {
      return { mean, stddev: 0 };
    }
    const squares = parsed.reduce((sum, value) => sum + (value - mean) ** 2, 0);
    return { mean, stddev: Math.sqrt(squares / (parsed.length - 1)) };
  }
  ratio(numerator, denominator) {
    return denominator === 0 ? void 0 : numerator / denominator;
  }
  actionableIndexes(findings) {
    return findings.flatMap(
      (finding, index) => "severity" in finding ? [index] : []
    );
  }
  async matchIssue(issue, findings, claimed) {
    const candidates = this.candidatesFor(issue, findings, claimed);
    for (const candidate of candidates) {
      const verdict = await this.judge.judge(issue, candidate.finding);
      if (verdict.same) {
        return {
          issue_id: issue.id,
          finding_index: candidate.index,
          reason: verdict.reason
        };
      }
    }
    return void 0;
  }
  candidatesFor(issue, findings, claimed) {
    const actionable = new Set(this.actionableIndexes(findings));
    const candidates = [];
    const anchors = [issue, ...issue.also_at ?? []];
    findings.forEach((finding, index) => {
      const onPath = anchors.filter((anchor) => anchor.path === finding.path);
      if (!actionable.has(index) || claimed.has(index) || onPath.length === 0) {
        return;
      }
      const distance = Math.min(
        ...onPath.map((anchor) => this.distance(anchor, finding))
      );
      if (distance <= this.lineWindow || finding.line === 0) {
        candidates.push({ index, finding, distance });
      }
    });
    return candidates.sort(
      (a, b) => a.distance - b.distance || a.index - b.index
    );
  }
  distance(anchor, finding) {
    if (anchor.line === 0) {
      return 0;
    }
    if (finding.line === 0) {
      return Number.MAX_SAFE_INTEGER;
    }
    const anchorStart = anchor.start_line ?? anchor.line;
    const findingStart = finding.start_line ?? finding.line;
    return Math.max(0, findingStart - anchor.line, anchorStart - finding.line);
  }
};

// src/eval/reporting/services/report-assembler/unavailable-judge-errors.ts
var JudgeUnavailableErrorPropsSchema = external_exports.object({ issueId: external_exports.string() });
var JudgeUnavailableError = class extends Error {
  constructor(props) {
    const { issueId } = JudgeUnavailableErrorPropsSchema.parse(props);
    super(`issue ${issueId} cannot be judged while assembling a report from finished runs`);
    this.name = "JudgeUnavailableError";
  }
};

// src/eval/reporting/services/report-assembler/unavailable-judge.ts
var UnavailableJudge = class {
  async judge(issue) {
    throw new JudgeUnavailableError({ issueId: issue.id });
  }
};

// src/eval/services/noise-floor/noise-floor.ts
var RecallNoiseFloor = class {
  compute(observations) {
    const datasets = [...new Set(observations.map((observation) => observation.dataset))].sort();
    return datasets.map((dataset) => this.forDataset(dataset, observations.filter((observation) => observation.dataset === dataset)));
  }
  forDataset(dataset, observations) {
    const perRepeat = this.group(observations, (observation) => String(observation.run)).map((runs) => this.mean(runs.map((run) => run.recall)));
    const perCaseSd = this.group(observations, (observation) => observation.caseId).map((runs) => this.sampleSd(runs.map((run) => run.recall))).filter((sd2) => sd2 !== void 0);
    const sd = this.sampleSd(perRepeat);
    const meanCaseSd = perCaseSd.length === 0 ? void 0 : this.mean(perCaseSd);
    return {
      dataset,
      repeats: perRepeat.length,
      recall: { mean: this.mean(perRepeat), ...sd === void 0 ? {} : { sd }, min: Math.min(...perRepeat), max: Math.max(...perRepeat) },
      ...meanCaseSd === void 0 ? {} : { meanCaseSd }
    };
  }
  group(observations, keyOf) {
    const groups = /* @__PURE__ */ new Map();
    for (const observation of observations) {
      const key = keyOf(observation);
      groups.set(key, [...groups.get(key) ?? [], observation]);
    }
    return [...groups.values()];
  }
  mean(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }
  sampleSd(values) {
    if (values.length < 2) return void 0;
    const mean = this.mean(values);
    return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
  }
};
var noiseFloor = new RecallNoiseFloor();

// src/eval/reporting/services/report-assembler/report-assembler.ts
var ScorerReportAssembler = class {
  scorer = new ReviewEvalScorer({ judge: new UnavailableJudge() });
  assemble(request) {
    const cases = [...request.cases];
    const scored = cases.filter((entry) => entry.valid && entry.score !== void 0);
    const datasets = [...new Set(scored.map((entry) => entry.dataset))].sort();
    const aggregate = {};
    for (const dataset of datasets) aggregate[dataset] = this.aggregateDataset(scored.filter((entry) => entry.dataset === dataset));
    const observations = this.completeRepeats(cases, request.stopReason !== void 0).flatMap(
      (entry) => entry.score?.recall === void 0 ? [] : [{ dataset: entry.dataset, caseId: entry.caseId, run: entry.run, recall: entry.score.recall }]
    );
    return {
      cases,
      aggregate,
      noiseFloor: noiseFloor.compute(observations),
      invalidRuns: cases.filter((entry) => !entry.valid).length,
      meta: { ...request.meta, truncated: request.stopReason !== void 0, ...request.stopReason === void 0 ? {} : { stopReason: request.stopReason } }
    };
  }
  aggregateDataset(entries) {
    const everything = this.scorer.aggregate(entries.flatMap((entry) => entry.score === void 0 ? [] : [entry.score]));
    const costed = this.scorer.aggregate(entries.flatMap((entry) => entry.score === void 0 || entry.costUnknown === true ? [] : [entry.score]));
    const timed = this.scorer.aggregate(entries.flatMap((entry) => entry.score === void 0 || entry.durationUnknown === true ? [] : [entry.score]));
    return {
      cases: everything.cases.map(
        (aggregate) => this.withMeasurements(aggregate, costed.cases.find((other) => other.case_id === aggregate.case_id), timed.cases.find((other) => other.case_id === aggregate.case_id))
      ),
      overall: this.withMeasurements(everything.overall, costed.overall, timed.overall)
    };
  }
  withMeasurements(aggregate, costed, timed) {
    const { cost_usd: _cost, duration_ms: _duration, ...rest } = aggregate;
    return {
      ...rest,
      ...costed?.cost_usd === void 0 ? {} : { cost_usd: costed.cost_usd },
      ...timed?.duration_ms === void 0 ? {} : { duration_ms: timed.duration_ms }
    };
  }
  completeRepeats(cases, cutShort) {
    if (!cutShort) return [...cases];
    const sizes = /* @__PURE__ */ new Map();
    for (const entry of cases) {
      const repeats = sizes.get(entry.dataset) ?? /* @__PURE__ */ new Map();
      repeats.set(entry.run, (repeats.get(entry.run) ?? 0) + 1);
      sizes.set(entry.dataset, repeats);
    }
    return cases.filter((entry) => {
      const repeats = sizes.get(entry.dataset) ?? /* @__PURE__ */ new Map();
      return repeats.get(entry.run) === Math.max(...repeats.values());
    });
  }
};
var reportAssembler = new ScorerReportAssembler();

// src/eval/reporting/services/shard-report-merger/shard-report-merger-errors.ts
var NoShardReportsErrorPropsSchema = external_exports.object({ directory: external_exports.string() });
var NoShardReportsError = class extends Error {
  constructor(props) {
    const { directory } = NoShardReportsErrorPropsSchema.parse(props);
    super(`no eval-report.json found under ${directory}`);
    this.name = "NoShardReportsError";
  }
};
var ShardReportInvalidErrorPropsSchema = external_exports.object({ path: external_exports.string(), detail: external_exports.string() });
var ShardReportInvalidError = class extends Error {
  constructor(props) {
    const { path, detail } = ShardReportInvalidErrorPropsSchema.parse(props);
    super(`the shard report ${path} is not a valid eval report: ${detail}`);
    this.name = "ShardReportInvalidError";
  }
};
var ShardConfigurationMismatchErrorPropsSchema = external_exports.object({ field: external_exports.string(), values: external_exports.array(external_exports.string()) });
var ShardConfigurationMismatchError = class extends Error {
  constructor(props) {
    const { field, values } = ShardConfigurationMismatchErrorPropsSchema.parse(props);
    super(`shards disagree on ${field}: ${values.join(", ")}`);
    this.name = "ShardConfigurationMismatchError";
  }
};
var DuplicateShardRunErrorPropsSchema = external_exports.object({ dataset: external_exports.string(), caseId: external_exports.string(), run: external_exports.number() });
var DuplicateShardRunError = class extends Error {
  constructor(props) {
    const { dataset, caseId, run } = DuplicateShardRunErrorPropsSchema.parse(props);
    super(`more than one shard reviewed ${dataset}/${caseId} at repeat ${run}`);
    this.name = "DuplicateShardRunError";
  }
};

// src/eval/reporting/services/shard-report-merger/shard-report-merger.ts
var ShardMergeRequestSchema = external_exports.object({
  reports: external_exports.array(external_exports.custom((value) => typeof value === "object" && value !== null)).min(1).describe("One report per shard that uploaded one."),
  missingShards: external_exports.number().int().min(0).default(0).describe("How many planned shards uploaded no report.")
});
var ConcatenatingShardReportMerger = class {
  merge(request) {
    const { reports, missingShards } = ShardMergeRequestSchema.parse(request);
    const meta = {
      reviewer: this.agreedValue(reports, "reviewer"),
      model: this.agreedModel(reports),
      judgeModel: this.agreedValue(reports, "judgeModel"),
      judgePromptSha256: this.agreedValue(reports, "judgePromptSha256"),
      reviewerPromptSha256: this.agreedValue(reports, "reviewerPromptSha256"),
      claudeCodeVersion: this.agreedValue(reports, "claudeCodeVersion"),
      requireFileCoverage: this.agreedFileCoverage(reports),
      ensembleLenses: this.agreedEnsembleLenses(reports),
      ...this.agreedLensSettings(reports),
      commit: this.agreedValue(reports, "commit")
    };
    return reportAssembler.assemble({ cases: this.mergedCases(reports), meta, stopReason: this.stopReason(reports, missingShards) });
  }
  agreedValue(reports, field) {
    const values = [...new Set(reports.map((report) => report.meta[field]))];
    if (values.length > 1) throw new ShardConfigurationMismatchError({ field, values });
    return values[0] ?? "";
  }
  agreedFileCoverage(reports) {
    const values = [...new Set(reports.map((report) => report.meta.requireFileCoverage))];
    if (values.length > 1) throw new ShardConfigurationMismatchError({ field: "requireFileCoverage", values: values.map(String) });
    return values[0] ?? false;
  }
  agreedEnsembleLenses(reports) {
    const settings = [...new Set(reports.map((report) => report.meta.ensembleLenses.join(",")))];
    if (settings.length > 1) throw new ShardConfigurationMismatchError({ field: "ensembleLenses", values: settings.map((lenses) => lenses === "" ? "none" : lenses) });
    return reports[0]?.meta.ensembleLenses ?? [];
  }
  agreedLensSettings(reports) {
    const models = [...new Set(reports.map((report) => report.meta.lensModel))];
    if (models.length > 1) throw new ShardConfigurationMismatchError({ field: "lensModel", values: models.map((value) => value ?? "not used") });
    const turns = [...new Set(reports.map((report) => report.meta.lensMaxTurns))];
    if (turns.length > 1) throw new ShardConfigurationMismatchError({ field: "lensMaxTurns", values: turns.map((value) => String(value ?? "not used")) });
    const digests = [...new Set(reports.map((report) => lensPromptsKey.key(report.meta)))];
    if (digests.length > 1) throw new ShardConfigurationMismatchError({ field: "lens prompts", values: digests.map((key) => `[${key}]`) });
    const { lensTemplateSha256, lensPromptSha256 } = reports[0]?.meta ?? {};
    return {
      ...models[0] === void 0 ? {} : { lensModel: models[0] },
      ...turns[0] === void 0 ? {} : { lensMaxTurns: turns[0] },
      ...lensTemplateSha256 === void 0 ? {} : { lensTemplateSha256 },
      ...lensPromptSha256 === void 0 ? {} : { lensPromptSha256 }
    };
  }
  agreedModel(reports) {
    const values = [...new Set(reports.map((report) => report.meta.model))];
    if (values.length > 1) throw new ShardConfigurationMismatchError({ field: "model", values: values.map((value) => value ?? "not used") });
    return values[0];
  }
  mergedCases(reports) {
    const seen = /* @__PURE__ */ new Set();
    const cases = reports.flatMap((report) => report.cases);
    for (const entry of cases) {
      const key = `${entry.dataset}\0${entry.caseId}\0${entry.run}`;
      if (seen.has(key)) throw new DuplicateShardRunError({ dataset: entry.dataset, caseId: entry.caseId, run: entry.run });
      seen.add(key);
    }
    return cases.sort((a, b) => a.run - b.run || a.dataset.localeCompare(b.dataset) || a.caseId.localeCompare(b.caseId));
  }
  stopReason(reports, missingShards) {
    const reasons = reports.flatMap((report) => report.meta.stopReason === void 0 ? [] : [report.meta.stopReason]);
    if (reasons.includes("usage-limit")) return "usage-limit";
    if (reasons.includes("missing-shards") || missingShards > 0) return "missing-shards";
    if (reasons.includes("interrupted")) return "interrupted";
    if (reasons.includes("cost-cap")) return "cost-cap";
    return void 0;
  }
};
var shardReportMerger = new ConcatenatingShardReportMerger();

// src/eval/reporting/services/summary-renderer/summary-renderer.ts
var MarkdownSummaryRenderer = class {
  render(run) {
    const { report } = run;
    const datasets = [...new Set(report.cases.map((entry) => entry.dataset))].sort();
    const rows = datasets.map((dataset) => this.row(dataset, report.cases.filter((entry) => entry.dataset === dataset), report.aggregate[dataset], report.noiseFloor.find((floor) => floor.dataset === dataset)));
    return [
      "## Evaluation",
      "",
      ...this.notice(run),
      "| Dataset | Recall (mean \xB1 sd across repeats) | Union recall | Precision | Cost, estimate (USD) | Mean duration | Valid runs | Invalid runs |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
      ...rows,
      "",
      "Cost is the sum of `cost_usd` over the valid runs and an estimate: runs that reported no cost, and invalid runs, are not counted.",
      "",
      "| Setting | Value |",
      "| --- | --- |",
      `| Reviewer | ${report.meta.reviewer} |`,
      `| Model | ${report.meta.model ?? "not used"} |`,
      `| Judge model | ${report.meta.judgeModel} |`,
      `| Judge prompt sha256 | \`${report.meta.judgePromptSha256}\` |`,
      `| Reviewer prompt sha256 | \`${report.meta.reviewerPromptSha256}\` |`,
      `| Claude Code | ${report.meta.claudeCodeVersion} |`,
      `| File coverage required | ${report.meta.requireFileCoverage ? "yes" : "no"} |`,
      `| Lens passes | ${report.meta.ensembleLenses.length === 0 ? "none" : report.meta.ensembleLenses.join(", ")} |`,
      `| Lens model | ${report.meta.lensModel ?? "not used"} |`,
      `| Lens max turns | ${report.meta.lensMaxTurns ?? "not used"} |`,
      `| Commit | \`${report.meta.commit.slice(0, 12)}\` |`,
      `| Shards | ${run.receivedShards} merged, ${run.missingShards} missing |`,
      ""
    ].join("\n");
  }
  notice(run) {
    const { stopReason } = run.report.meta;
    if (!run.report.meta.truncated) return [];
    const missing = run.missingShards > 0 ? ` ${run.missingShards} planned shard(s) uploaded no report.` : "";
    return [`> **TRUNCATED (${stopReason ?? "unknown"}).** The run stopped before reviewing every selected case and repeat, so these figures are partial.${missing}`, ""];
  }
  row(dataset, cases, aggregate, floor) {
    const overall = aggregate?.overall;
    const cost = cases.reduce((sum, entry) => sum + (entry.valid && entry.costUnknown !== true ? entry.score?.cost_usd ?? 0 : 0), 0);
    const invalid = cases.filter((entry) => !entry.valid).length;
    const cells = [
      dataset,
      this.recall(floor),
      this.number(overall?.union_recall),
      this.number(overall?.precision?.mean),
      cost.toFixed(2),
      overall?.duration_ms === void 0 ? "n/a" : `${(overall.duration_ms.mean / 1e3).toFixed(0)} s`,
      String(overall?.runs ?? 0),
      String(invalid)
    ];
    return `| ${cells.join(" | ")} |`;
  }
  recall(floor) {
    if (floor === void 0) return "n/a";
    if (floor.recall.sd === void 0) return `${floor.recall.mean.toFixed(2)} (1 repeat, no spread)`;
    return `${floor.recall.mean.toFixed(2)} \xB1 ${floor.recall.sd.toFixed(2)} (${floor.repeats} repeats)`;
  }
  number(value) {
    return value === void 0 ? "n/a" : value.toFixed(2);
  }
};
var summaryRenderer = new MarkdownSummaryRenderer();

// src/eval/reporting/services/aggregate-eval-command/aggregate-eval-command.ts
var DirectoryAggregateEvalCommandPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the shards folder, expected shard count and output locations come from.")
});
var DirectoryAggregateEvalCommand = class {
  props;
  constructor(props) {
    this.props = DirectoryAggregateEvalCommandPropsSchema.parse(props);
  }
  /** Exits 1 when the merged run stopped at a Claude usage limit or lacks planned shards; a cost cap the caller asked for exits 0. */
  async run() {
    const input = this.props.environment.evalInput();
    const shardsDir = resolve5(input.EVAL_SHARDS_DIR);
    const outDir = resolve5(input.EVAL_OUT_DIR);
    const reports = this.shardReports(shardsDir);
    const missingShards = Math.max(0, (input.EVAL_EXPECTED_SHARDS ?? reports.length) - reports.length);
    const merged = { report: shardReportMerger.merge({ reports, missingShards }), receivedShards: reports.length, missingShards };
    const summary = summaryRenderer.render(merged);
    mkdirSync3(outDir, { recursive: true });
    writeFileSync3(join4(outDir, "metrics.json"), `${JSON.stringify(MetricsWireSchema.parse(merged), null, 2)}
`);
    writeFileSync3(join4(outDir, "summary.md"), summary);
    if (input.GITHUB_STEP_SUMMARY !== void 0) appendFileSync(input.GITHUB_STEP_SUMMARY, `${summary}
`);
    const code = this.report(merged, outDir);
    if (input.EVAL_BASELINE_PATH === void 0) return code;
    const comparison = this.compare(merged, resolve5(input.EVAL_BASELINE_PATH));
    appendFileSync(join4(outDir, "summary.md"), comparison.section);
    if (input.GITHUB_STEP_SUMMARY !== void 0) appendFileSync(input.GITHUB_STEP_SUMMARY, `${comparison.section}
`);
    return comparison.failed ? 1 : code;
  }
  /**
   * The step-summary section comparing the run with the baseline, with its annotation printed, run after the run's own
   * files are written. A refusal (another judge, another file-coverage or lens setting, a dataset or cases the baseline lacks) becomes a section and a warning
   * without figures and does not fail the job. A baseline file that is missing, unreadable or not a metrics file is a
   * misconfiguration: it is reported the same way, and the job exits 1.
   */
  compare(merged, baselinePath) {
    try {
      const comparison = baselineComparer.compare({ report: merged.report, baseline: baselineSource.load(baselinePath) });
      process.stdout.write(`${comparisonRenderer.notice(comparison)}
`);
      return { section: `
${comparisonRenderer.summary(comparison)}`, failed: false };
    } catch (error) {
      const refused = error instanceof JudgeMismatchError || error instanceof FileCoverageMismatchError || error instanceof EnsembleLensesMismatchError || error instanceof LensSettingsMismatchError || error instanceof BaselineDatasetMissingError || error instanceof NoComparableCasesError;
      const unusable = error instanceof BaselineMissingError || error instanceof BaselineUnreadableError || error instanceof BaselineInvalidError;
      if (!refused && !unusable) throw error;
      process.stdout.write(`${comparisonRenderer.refusalNotice(error.message)}
`);
      return { section: `
${comparisonRenderer.refusalSummary(error.message)}`, failed: unusable };
    }
  }
  shardReports(shardsDir) {
    if (!existsSync4(shardsDir)) throw new NoShardReportsError({ directory: shardsDir });
    const files = readdirSync(shardsDir, { recursive: true, encoding: "utf8" }).filter((entry) => basename(entry) === "eval-report.json").sort();
    if (files.length === 0) throw new NoShardReportsError({ directory: shardsDir });
    return files.map((file) => {
      const path = join4(shardsDir, file);
      const parsed = EvalReportJsonSchema.safeParse(readFileSync5(path, "utf8"));
      if (!parsed.success) throw new ShardReportInvalidError({ path, detail: external_exports.prettifyError(parsed.error) });
      return parsed.data;
    });
  }
  report(merged, outDir) {
    const { truncated, stopReason } = merged.report.meta;
    const state = truncated ? `TRUNCATED (${stopReason ?? "unknown"})` : "complete";
    if (truncated) process.stdout.write(`::warning title=Evaluation truncated::stopped at ${stopReason ?? "unknown"}; the figures are partial
`);
    process.stdout.write(`Merged ${merged.receivedShards} shards (${merged.missingShards} missing), ${merged.report.cases.length} runs, ${merged.report.invalidRuns} invalid, ${state}. Metrics: ${join4(outDir, "metrics.json")}
`);
    return merged.missingShards > 0 || stopReason === "usage-limit" || stopReason === "interrupted" ? 1 : 0;
  }
};

// src/eval/services/eval-command/eval-command.ts
import { mkdirSync as mkdirSync9 } from "node:fs";
import { join as join11, resolve as resolve6 } from "node:path";

// src/eval/services/case-builder/planted-case-builder.ts
import { execFileSync } from "node:child_process";
import { existsSync as existsSync5, mkdirSync as mkdirSync4, readFileSync as readFileSync7, rmSync as rmSync2 } from "node:fs";
import { join as join6 } from "node:path";

// src/eval/services/case-builder/case-builder-errors.ts
var CloneFailedErrorPropsSchema = external_exports.object({ repo: external_exports.string(), detail: external_exports.string() });
var CloneFailedError = class extends Error {
  constructor(props) {
    const { repo, detail } = CloneFailedErrorPropsSchema.parse(props);
    super(`could not clone ${repo}: ${detail}`);
    this.name = "CloneFailedError";
  }
};
var FetchFailedErrorPropsSchema = external_exports.object({ repo: external_exports.string(), detail: external_exports.string() });
var FetchFailedError = class extends Error {
  constructor(props) {
    const { repo, detail } = FetchFailedErrorPropsSchema.parse(props);
    super(`could not fetch ${repo}: ${detail}`);
    this.name = "FetchFailedError";
  }
};
var SourceCommitUnreachableErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), repo: external_exports.string(), sha: external_exports.string() });
var SourceCommitUnreachableError = class extends Error {
  constructor(props) {
    const { caseId, repo, sha } = SourceCommitUnreachableErrorPropsSchema.parse(props);
    super(`case ${caseId}: commit ${sha} is not reachable in ${repo}`);
    this.name = "SourceCommitUnreachableError";
  }
};
var BaseShaMismatchErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), expected: external_exports.string(), actual: external_exports.string() });
var BaseShaMismatchError = class extends Error {
  constructor(props) {
    const { caseId, expected, actual } = BaseShaMismatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: base_sha is ${expected} but the source commit's first parent is ${actual}`);
    this.name = "BaseShaMismatchError";
  }
};
var PatchDoesNotApplyErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), detail: external_exports.string() });
var PatchDoesNotApplyError = class extends Error {
  constructor(props) {
    const { caseId, detail } = PatchDoesNotApplyErrorPropsSchema.parse(props);
    super(`case ${caseId}: plant.patch does not apply: ${detail}`);
    this.name = "PatchDoesNotApplyError";
  }
};
var HeadShaMismatchErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), expected: external_exports.string(), actual: external_exports.string() });
var HeadShaMismatchError = class extends Error {
  constructor(props) {
    const { caseId, expected, actual } = HeadShaMismatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: rebuilt head ${actual} differs from the recorded head_sha ${expected}`);
    this.name = "HeadShaMismatchError";
  }
};
var PlantMarkerInPatchErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), marker: external_exports.string(), line: external_exports.string() });
var PlantMarkerInPatchError = class extends Error {
  constructor(props) {
    const { caseId, marker, line } = PlantMarkerInPatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: plant.patch adds a line containing ${marker}: ${line}`);
    this.name = "PlantMarkerInPatchError";
  }
};
var IssuePathMissingAtHeadErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), issueId: external_exports.string(), path: external_exports.string() });
var IssuePathMissingAtHeadError = class extends Error {
  constructor(props) {
    const { caseId, issueId, path } = IssuePathMissingAtHeadErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on ${path}, which does not exist at head`);
    this.name = "IssuePathMissingAtHeadError";
  }
};
var IssueLineBeyondFileErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), issueId: external_exports.string(), path: external_exports.string(), line: external_exports.number(), lineCount: external_exports.number() });
var IssueLineBeyondFileError = class extends Error {
  constructor(props) {
    const { caseId, issueId, path, line, lineCount } = IssueLineBeyondFileErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on line ${line} of ${path}, which has ${lineCount} lines`);
    this.name = "IssueLineBeyondFileError";
  }
};
var IssuePathUntouchedByPatchErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), issueId: external_exports.string(), path: external_exports.string() });
var IssuePathUntouchedByPatchError = class extends Error {
  constructor(props) {
    const { caseId, issueId, path } = IssuePathUntouchedByPatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on ${path}, which plant.patch does not touch`);
    this.name = "IssuePathUntouchedByPatchError";
  }
};
var IssueAnchorOutsideDiffErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), issueId: external_exports.string(), path: external_exports.string(), line: external_exports.number() });
var IssueAnchorOutsideDiffError = class extends Error {
  constructor(props) {
    const { caseId, issueId, path, line } = IssueAnchorOutsideDiffErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on line ${line} of ${path}, outside every changed hunk of base..head`);
    this.name = "IssueAnchorOutsideDiffError";
  }
};

// src/eval/services/case-builder/diff-build-checks.ts
import { readFileSync as readFileSync6 } from "node:fs";
import { join as join5 } from "node:path";
var DiffBuildChecks = class _DiffBuildChecks {
  static plantMarker = /\b(BUG|PLANT|TODO)\b/i;
  static newSideOfHunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm;
  verify(request) {
    const caseId = request.plantedCase.eval.id;
    const git = new LocalWorkspaceGit({ cwd: request.workspace });
    const patchedPaths = new Set(git.run(["diff", "--name-only", request.plantedCase.source.commitSha, request.headSha]).split("\n"));
    this.rejectPlantMarkers(caseId, request.patch);
    for (const issue of request.plantedCase.eval.issues) {
      this.verifyIssue({ caseId, issue, git, request, patchedPaths });
    }
  }
  rejectPlantMarkers(caseId, patch) {
    for (const line of patch.split("\n")) {
      const marker = line.startsWith("+") && !line.startsWith("+++") ? _DiffBuildChecks.plantMarker.exec(line) : null;
      if (marker !== null) throw new PlantMarkerInPatchError({ caseId, marker: marker[1], line });
    }
  }
  verifyIssue(context) {
    const { caseId, issue, git, request, patchedPaths } = context;
    const where = { caseId, issueId: issue.id, path: issue.path };
    const lineCount = this.lineCountAtHead(request.workspace, issue.path);
    if (lineCount === null) throw new IssuePathMissingAtHeadError(where);
    if (issue.line > lineCount) throw new IssueLineBeyondFileError({ ...where, line: issue.line, lineCount });
    const missingTest = issue.category === "testing";
    if (!patchedPaths.has(issue.path) && !missingTest) throw new IssuePathUntouchedByPatchError(where);
    if (issue.line > 0 && !this.changedLines(git, request, issue.path).has(issue.line)) {
      throw new IssueAnchorOutsideDiffError({ ...where, line: issue.line });
    }
  }
  lineCountAtHead(workspace, path) {
    let text;
    try {
      text = readFileSync6(join5(workspace, path), "utf8");
    } catch {
      return null;
    }
    const lines = text.split("\n");
    return text.endsWith("\n") ? lines.length - 1 : lines.length;
  }
  /** The head-side lines of base..head hunks; a pure deletion counts as the two lines around it, which survive. */
  changedLines(git, request, path) {
    const diff = git.run(["diff", "-U0", request.plantedCase.eval.base_sha, request.headSha, "--", path]);
    const changed = /* @__PURE__ */ new Set();
    for (const hunk of diff.matchAll(_DiffBuildChecks.newSideOfHunk)) {
      const start = Number(hunk[1]);
      const length = hunk[2] === void 0 ? 1 : Number(hunk[2]);
      if (length === 0) {
        changed.add(start);
        changed.add(start + 1);
      }
      for (let line = start; line < start + length; line++) changed.add(line);
    }
    return changed;
  }
};

// src/eval/services/case-builder/planted-case-builder.ts
var CachedClonePlantedCaseBuilderPropsSchema = external_exports.object({
  store: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the cases are read from."),
  cacheDir: external_exports.string().min(1).describe("Holds one blobless clone per source repository and one worktree per case."),
  remoteBaseUrl: external_exports.string().min(1).default("https://github.com/").describe("Prefix of the source repository's clone URL, ending in a slash."),
  gitPassthrough: external_exports.object({ PATH: external_exports.string().optional(), HOME: external_exports.string().optional() }).describe("The only inherited environment `commit-tree` sees; it fixes the rest so the head is reproducible.")
});
var CachedClonePlantedCaseBuilder = class _CachedClonePlantedCaseBuilder {
  static evalIdentity = { name: "flight-rules-review eval", email: "eval@flight-rules-review.invalid" };
  props;
  buildChecks = new DiffBuildChecks();
  constructor(props) {
    this.props = CachedClonePlantedCaseBuilderPropsSchema.parse(props);
  }
  build(caseId, options = {}) {
    const plantedCase = this.props.store.load(caseId);
    const { repo, base_sha: baseSha } = plantedCase.eval;
    const sourceSha = plantedCase.source.commitSha;
    const patchPath = this.props.store.patchPath(caseId);
    const cache = new LocalWorkspaceGit({ cwd: this.ensureClone(repo) });
    this.requireCommit({ cache, caseId, repo, sha: sourceSha });
    const firstParent = cache.run(["rev-parse", `${sourceSha}^1`]);
    if (firstParent !== baseSha) throw new BaseShaMismatchError({ caseId, expected: baseSha, actual: firstParent });
    const workspace = this.addWorktree(cache, caseId, sourceSha);
    const git = new LocalWorkspaceGit({ cwd: workspace });
    this.applyPatch(git, caseId, patchPath);
    const headSha = this.commitPlantedTree({ git, workspace, cache, sourceSha, baseSha });
    if (!options.record && headSha !== plantedCase.eval.head_sha) {
      throw new HeadShaMismatchError({ caseId, expected: plantedCase.eval.head_sha, actual: headSha });
    }
    git.run(["reset", "--hard", headSha]);
    this.buildChecks.verify({ plantedCase, patch: readFileSync7(patchPath, "utf8"), workspace, headSha });
    if (options.record) this.props.store.recordHeadSha(caseId, headSha);
    return { workspace, baseSha, headSha, pull: plantedCase.pull };
  }
  ensureClone(repo) {
    const cloneDir = join6(this.props.cacheDir, "clones", repo.replace("/", "__"));
    if (!existsSync5(join6(cloneDir, ".git"))) {
      mkdirSync4(cloneDir, { recursive: true });
      this.cloneInto(repo, cloneDir);
    }
    return cloneDir;
  }
  cloneInto(repo, cloneDir) {
    try {
      execFileSync("git", ["clone", "--filter=blob:none", "--no-checkout", `${this.props.remoteBaseUrl}${repo}`, cloneDir], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (error) {
      throw new CloneFailedError({ repo, detail: error instanceof Error ? error.message : String(error) });
    }
  }
  requireCommit(context) {
    const { cache, caseId, repo, sha } = context;
    if (cache.hasCommit(sha)) return;
    try {
      cache.run(["fetch", "--filter=blob:none", "origin"]);
    } catch (error) {
      throw new FetchFailedError({ repo, detail: error instanceof Error ? error.message : String(error) });
    }
    if (!cache.hasCommit(sha)) throw new SourceCommitUnreachableError({ caseId, repo, sha });
  }
  addWorktree(cache, caseId, sourceSha) {
    const workspace = join6(this.props.cacheDir, "workspaces", caseId);
    rmSync2(workspace, { recursive: true, force: true });
    mkdirSync4(join6(this.props.cacheDir, "workspaces"), { recursive: true });
    cache.run(["worktree", "prune"]);
    cache.run(["worktree", "add", "--detach", workspace, sourceSha]);
    return workspace;
  }
  applyPatch(git, caseId, patchPath) {
    try {
      git.run(["-c", "core.autocrlf=false", "apply", "--index", patchPath]);
    } catch (error) {
      throw new PatchDoesNotApplyError({ caseId, detail: error instanceof Error ? error.message : String(error) });
    }
  }
  /** Commits the patched tree on the case's base with the source commit's message and a fixed identity and dates. */
  commitPlantedTree(context) {
    const { git, workspace, cache, sourceSha, baseSha } = context;
    const { name, email } = _CachedClonePlantedCaseBuilder.evalIdentity;
    const date = `@${cache.run(["log", "-1", "--format=%ct", sourceSha])} +0000`;
    const { PATH, HOME } = this.props.gitPassthrough;
    const inherited = { ...PATH === void 0 ? {} : { PATH }, ...HOME === void 0 ? {} : { HOME } };
    return execFileSync(
      "git",
      ["-C", workspace, "-c", "commit.gpgSign=false", "-c", "i18n.commitEncoding=UTF-8", "commit-tree", "--no-gpg-sign", git.run(["write-tree"]), "-p", baseSha, "-F", "-"],
      {
        encoding: "utf8",
        input: `${cache.run(["log", "-1", "--format=%B", sourceSha])}
`,
        env: { ...inherited, GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_COMMITTER_DATE: date }
      }
    ).trim();
  }
};

// src/eval/services/case-gathering/case-context-gatherer.ts
import { join as join8 } from "node:path";

// src/action-steps/services/historic-gathering/historic-review-context-gatherer.ts
import { mkdirSync as mkdirSync5 } from "node:fs";
import { join as join7 } from "node:path";

// src/action-steps/services/historic-gathering/historic-gather-errors.ts
var HistoricMissingCommitErrorPropsSchema = external_exports.object({ sha: external_exports.string() });
var HistoricMissingCommitError = class extends Error {
  constructor(props) {
    const { sha } = HistoricMissingCommitErrorPropsSchema.parse(props);
    super(`the recorded base commit ${sha} is not in the workspace; clone the repository with its full history`);
    this.name = "HistoricMissingCommitError";
  }
};

// src/pull-request/services/git-changes/git-change-set-errors.ts
var UnknownChangeStatusErrorPropsSchema = external_exports.object({ status: external_exports.string(), path: external_exports.string() });
var UnknownChangeStatusError = class extends Error {
  constructor(props) {
    const { status, path } = UnknownChangeStatusErrorPropsSchema.parse(props);
    super(`git reported status ${status} for ${path}, which has no pull request file status`);
    this.name = "UnknownChangeStatusError";
  }
};
var MalformedDiffStatErrorPropsSchema = external_exports.object({ output: external_exports.string() });
var MalformedDiffStatError = class extends Error {
  constructor(props) {
    const { output } = MalformedDiffStatErrorPropsSchema.parse(props);
    super(`unreadable git diff --numstat record: ${JSON.stringify(output)}`);
    this.name = "MalformedDiffStatError";
  }
};

// src/pull-request/services/git-changes/git-change-set.ts
var LocalGitChangeSetPropsSchema = external_exports.object({
  git: external_exports.custom((value) => typeof value === "object" && value !== null)
});
var LocalGitChangeSet = class _LocalGitChangeSet {
  static statuses = { A: "added", D: "removed", M: "modified", T: "modified", R: "renamed", C: "copied" };
  static numstatRecord = /^(\d+|-)\t(\d+|-)\t(.*)$/s;
  props;
  constructor(props) {
    this.props = LocalGitChangeSetPropsSchema.parse(props);
  }
  collect(request) {
    const range = [request.mergeBase, request.headSha];
    const counts = this.lineCounts(this.props.git.run(["diff", "--numstat", "-z", "--find-renames", ...range]));
    const files = this.fileStatuses(this.props.git.run(["diff", "--name-status", "-z", "--find-renames", ...range])).map((file) => {
      const { additions, deletions } = counts.get(file.filename) ?? { additions: 0, deletions: 0 };
      return { ...file, additions, deletions };
    });
    const changedLines = files.reduce((total, file) => total + file.additions + file.deletions, 0);
    return { files, changedLines };
  }
  fileStatuses(output) {
    const tokens = output.split("\0").filter((token) => token !== "");
    const files = [];
    for (let index = 0; index < tokens.length; ) {
      const letter = tokens[index++];
      const moved = letter.startsWith("R") || letter.startsWith("C");
      const previous = moved ? tokens[index++] : void 0;
      const filename = tokens[index++];
      const status = _LocalGitChangeSet.statuses[letter.charAt(0)];
      if (status === void 0) throw new UnknownChangeStatusError({ status: letter, path: filename });
      files.push(previous === void 0 ? { filename, status } : { filename, status, previous_filename: previous });
    }
    return files;
  }
  lineCounts(output) {
    const tokens = output.split("\0").filter((token) => token !== "");
    const counts = /* @__PURE__ */ new Map();
    for (let index = 0; index < tokens.length; ) {
      const token = tokens[index++];
      const record = _LocalGitChangeSet.numstatRecord.exec(token);
      if (record === null) throw new MalformedDiffStatError({ output: token });
      const renamed = record[3] === "";
      if (renamed) index++;
      const path = renamed ? tokens[index++] : record[3];
      counts.set(path, { additions: this.lines(record[1]), deletions: this.lines(record[2]) });
    }
    return counts;
  }
  lines(count2) {
    return count2 === "-" ? 0 : Number(count2);
  }
};

// src/action-steps/services/historic-gathering/historic-review-context-gatherer.ts
var GitHistoricReviewContextGathererPropsSchema = external_exports.object({
  workspace: external_exports.string().describe("The repository checked out at the recorded head."),
  baseSha: external_exports.string().describe("The commit the change is reviewed against; also the trusted source of the repository rules."),
  headSha: external_exports.string(),
  repository: external_exports.string().describe("The repository as owner/name."),
  kitHome: external_exports.string().describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  outDir: external_exports.string().describe("Where the `context` directory is written."),
  contextPath: external_exports.string().describe("The repository's own review rules file, read at the base commit."),
  maxChangedLines: external_exports.number().int().positive(),
  title: external_exports.string().describe("The title the reviewer sees in place of a pull request title."),
  body: external_exports.string().nullable().describe("The description the reviewer sees in place of a pull request description."),
  requireFileCoverage: external_exports.boolean().describe("Ask the reviewer for file coverage and require it in the schema, as the action's `require-file-coverage` input does."),
  passSettings: PassSettingsSchema.describe("The primary pass and the lens passes that follow it, planned the way the action's gather step plans them.")
});
var GitHistoricReviewContextGatherer = class _GitHistoricReviewContextGatherer {
  static recordedHead = "recorded-head";
  static recordedBase = "recorded-base";
  props;
  constructor(props) {
    this.props = GitHistoricReviewContextGathererPropsSchema.parse(props);
  }
  gather() {
    const { workspace, baseSha, headSha, outDir, maxChangedLines } = this.props;
    const git = new LocalWorkspaceGit({ cwd: workspace });
    this.verifyCheckout(git);
    const contextDir = join7(outDir, "context");
    mkdirSync5(contextDir, { recursive: true });
    const mergeBase = git.run(["merge-base", baseSha, headSha]);
    const changes = new LocalGitChangeSet({ git }).collect({ mergeBase, headSha });
    const gathered = { headSha, baseSha, mergeBase, trustedRef: baseSha, contextDir, passes: [], schema: {}, charters: [], tierA: [], requireFileCoverage: this.props.requireFileCoverage, changedPaths: headPaths.of(changes.files), changedLines: changes.changedLines, incompleteReason: "" };
    if (changes.changedLines > maxChangedLines) return { ...gathered, incompleteReason: this.tooLarge(changes.changedLines) };
    const files = new ReviewerContextFiles({ directory: contextDir });
    const policy = this.writeReviewPolicy(files, changes);
    this.writeChange(files, git, changes, mergeBase);
    this.writeGitHubSubstitutes(files, changes, mergeBase);
    return {
      ...gathered,
      passes: reviewPassPlanner.plan({
        settings: this.props.passSettings,
        kitHome: this.props.kitHome,
        outDir: this.props.outDir,
        prNumber: 0,
        repository: this.props.repository,
        contextDir,
        trustedRef: baseSha,
        headSha,
        requireFileCoverage: this.props.requireFileCoverage
      }),
      schema: strictMode.reviewerSchema({ kitHome: this.props.kitHome, requireFileCoverage: this.props.requireFileCoverage }),
      charters: policy.charters,
      tierA: policy.tierA
    };
  }
  tooLarge(changedLines) {
    return `the recorded change touches ${changedLines} lines, above the ${this.props.maxChangedLines}-line review limit`;
  }
  verifyCheckout(git) {
    const { baseSha, headSha } = this.props;
    if (git.run(["rev-parse", "HEAD"]) !== headSha) throw new WorkspaceHeadMismatchError({ headSha });
    if (!git.hasCommit(baseSha)) throw new HistoricMissingCommitError({ sha: baseSha });
  }
  writeReviewPolicy(files, changes) {
    const { kitHome, workspace, baseSha, contextPath } = this.props;
    const policy = new FileReviewPolicy({ home: join7(kitHome, "flight-rules") });
    const loaded = policy.load({ paths: changes.files.map((file) => file.filename) });
    const rules = policy.repository({ cwd: workspace, trustedRef: baseSha, contextPath });
    files.writeReviewMaterials(loaded);
    files.writeRepositoryRules({ trustedRef: baseSha, defaultBranch: _GitHistoricReviewContextGatherer.recordedBase, rules });
    return { charters: loaded.charters.map((charter) => charter.id), tierA: loaded.tierA };
  }
  writeChange(files, git, changes, mergeBase) {
    const { headSha } = this.props;
    files.writeDiff(git.run(["diff", "--no-color", "--find-renames", mergeBase, headSha]));
    files.writeHistory(new GitChangeHistory({ git }).collect({ mergeBase, headSha, files: changes.files }));
  }
  writeGitHubSubstitutes(files, changes, mergeBase) {
    const { repository, baseSha, headSha, title, body } = this.props;
    files.writePriorFindings({ commitsSince: "first review of this change", recoveryNotes: [], records: [] });
    files.writeConversation({ issueComments: [], reviews: [] });
    files.writePullRequest({
      repository,
      number: 0,
      url: "",
      title,
      body,
      author: { login: "unknown", id: 0 },
      head: { ref: _GitHistoricReviewContextGatherer.recordedHead, sha: headSha },
      base: { ref: _GitHistoricReviewContextGatherer.recordedBase, sha: baseSha, mergeBase, defaultBranch: _GitHistoricReviewContextGatherer.recordedBase },
      stacked: false,
      changedLines: changes.changedLines,
      files: changes.files.map((file) => ({
        filename: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
        previousFilename: file.previous_filename
      }))
    });
    files.writeChecks(checksFile.notCollected("this review covers a recorded head, not a live pull request", headSha, (/* @__PURE__ */ new Date()).toISOString()));
    files.writeAuthority({ policyDescription: decisionAuthority.describePolicy({ owners: {}, requireMapping: true }, "unknown"), commenters: [] });
  }
};

// src/eval/services/case-gathering/case-context-gatherer.ts
var GitCaseContextGathererPropsSchema = external_exports.object({
  kitHome: external_exports.string().min(1).describe("The directory holding `prompts/`, `flight-rules/` and the contracts."),
  outDir: external_exports.string().min(1).describe("Absolute; the reviewer is pointed at the context directory from the case worktree."),
  contextPath: external_exports.string().min(1).describe("The repository's own review rules file, read at each case's base."),
  maxChangedLines: external_exports.number().int().positive(),
  requireFileCoverage: external_exports.boolean().describe("Ask each case's reviewer for file coverage and require it, as the action's `require-file-coverage` input does."),
  passSettings: PassSettingsSchema.describe("The primary pass and the lens passes each case gets.")
});
var GitCaseContextGatherer = class {
  props;
  constructor(props) {
    this.props = GitCaseContextGathererPropsSchema.parse(props);
  }
  gather(request) {
    const { plantedCase, built, run } = request;
    return new GitHistoricReviewContextGatherer({
      workspace: built.workspace,
      baseSha: built.baseSha,
      headSha: built.headSha,
      repository: plantedCase.eval.repo,
      kitHome: this.props.kitHome,
      outDir: join8(this.props.outDir, plantedCase.eval.id, String(run)),
      contextPath: this.props.contextPath,
      maxChangedLines: this.props.maxChangedLines,
      title: built.pull.title,
      body: built.pull.body,
      requireFileCoverage: this.props.requireFileCoverage,
      passSettings: this.props.passSettings
    }).gather();
  }
};

// src/eval/services/case-store/case-store.ts
import { existsSync as existsSync6, readdirSync as readdirSync2, readFileSync as readFileSync8, writeFileSync as writeFileSync4 } from "node:fs";
import { join as join9 } from "node:path";

// src/eval/schemas/planted-case/planted-case-schema.ts
var PlantedSourceSchema = external_exports.strictObject({
  commit_sha: external_exports.string().regex(/^[0-9a-f]{40}$/).describe("The public commit C the bug is planted on; its first parent is the review base."),
  pull_number: external_exports.number().int().positive().optional().describe("The pull request C was merged from, when it has one."),
  license: external_exports.string().min(1).describe("The SPDX identifier of the source repository's license as of C.")
}).transform(({ commit_sha, pull_number, license }) => ({ commitSha: commit_sha, pullNumber: pull_number, license }));
var PlantSchema = external_exports.strictObject({
  patch: external_exports.string().regex(/^[^/\\]+$/, { message: "must be a bare file name in the case directory" }).refine((name) => name !== "." && name !== "..", { message: "must be a bare file name in the case directory" }).describe("The name of the patch file beside case.json; a bare file name, so it cannot leave the case directory."),
  classes: external_exports.array(external_exports.string().min(1)).min(1).describe("The bug classes the patch plants, such as `swallowed-error`.")
});
var PullSchema = external_exports.strictObject({
  title: external_exports.string().min(1).describe("The pull request title the reviewer is shown."),
  body: external_exports.string().describe("The pull request body the reviewer is shown.")
});
var PlantedCaseSchema = external_exports.strictObject({
  eval: EvalCaseSchema,
  source: PlantedSourceSchema,
  plant: PlantSchema,
  pull: PullSchema
});
var PlantedCaseJsonSchema = jsonTextSchema("planted case manifest").pipe(PlantedCaseSchema);

// src/eval/services/case-store/case-store-errors.ts
var UnknownCaseErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), directory: external_exports.string() });
var UnknownCaseError = class extends Error {
  constructor(props) {
    const { caseId, directory } = UnknownCaseErrorPropsSchema.parse(props);
    super(`no case ${caseId} under ${directory}`);
    this.name = "UnknownCaseError";
  }
};
var CaseManifestInvalidErrorPropsSchema = external_exports.object({ caseId: external_exports.string(), detail: external_exports.string() });
var CaseManifestInvalidError = class extends Error {
  constructor(props) {
    const { caseId, detail } = CaseManifestInvalidErrorPropsSchema.parse(props);
    super(`case ${caseId} has an invalid case.json: ${detail}`);
    this.name = "CaseManifestInvalidError";
  }
};
var CaseIdMismatchErrorPropsSchema = external_exports.object({ directoryName: external_exports.string(), caseId: external_exports.string() });
var CaseIdMismatchError = class extends Error {
  constructor(props) {
    const { directoryName, caseId } = CaseIdMismatchErrorPropsSchema.parse(props);
    super(`case directory ${directoryName} declares the id ${caseId}`);
    this.name = "CaseIdMismatchError";
  }
};
var HeadShaFieldMissingErrorPropsSchema = external_exports.object({ caseId: external_exports.string() });
var HeadShaFieldMissingError = class extends Error {
  constructor(props) {
    const { caseId } = HeadShaFieldMissingErrorPropsSchema.parse(props);
    super(`case ${caseId} must contain exactly one head_sha field to record into`);
    this.name = "HeadShaFieldMissingError";
  }
};

// src/eval/services/case-store/case-store.ts
var DirectoryCaseStorePropsSchema = external_exports.object({
  directory: external_exports.string().min(1).describe("The folder holding one subfolder per case.")
});
var DirectoryCaseStore = class _DirectoryCaseStore {
  static headShaField = /("head_sha"\s*:\s*")[^"]*(")/g;
  props;
  constructor(props) {
    this.props = DirectoryCaseStorePropsSchema.parse(props);
  }
  ids() {
    return readdirSync2(this.props.directory, { withFileTypes: true }).filter((entry) => entry.isDirectory() && existsSync6(this.manifestPath(entry.name))).map((entry) => entry.name).sort();
  }
  load(caseId) {
    const manifestPath = this.manifestPath(caseId);
    if (!existsSync6(manifestPath)) throw new UnknownCaseError({ caseId, directory: this.props.directory });
    const parsed = PlantedCaseJsonSchema.safeParse(readFileSync8(manifestPath, "utf8"));
    if (!parsed.success) throw new CaseManifestInvalidError({ caseId, detail: external_exports.prettifyError(parsed.error) });
    if (parsed.data.eval.id !== caseId) throw new CaseIdMismatchError({ directoryName: caseId, caseId: parsed.data.eval.id });
    return parsed.data;
  }
  patchPath(caseId) {
    return join9(this.props.directory, caseId, this.load(caseId).plant.patch);
  }
  recordHeadSha(caseId, headSha) {
    const manifestPath = this.manifestPath(caseId);
    const text = readFileSync8(manifestPath, "utf8");
    if ((text.match(_DirectoryCaseStore.headShaField) ?? []).length !== 1) throw new HeadShaFieldMissingError({ caseId });
    writeFileSync4(manifestPath, text.replace(_DirectoryCaseStore.headShaField, `$1${headSha}$2`));
  }
  manifestPath(caseId) {
    return join9(this.props.directory, caseId, "case.json");
  }
};

// src/eval/services/claude-session/claude-cli-session.ts
import { mkdirSync as mkdirSync6, writeFileSync as writeFileSync5 } from "node:fs";
import { join as join10 } from "node:path";

// src/eval/schemas/stream-transcript/stream-transcript-schema.ts
var StreamTranscriptSchema = external_exports.string().transform(
  (text) => text.split("\n").filter((line) => line.trim() !== "").flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  })
);

// src/eval/services/claude-session/claude-cli-session.ts
var ReviewerSessionRequestSchema = external_exports.object({
  caseId: external_exports.string().min(1),
  run: external_exports.number().int().min(0),
  passId: external_exports.string().min(1).describe("Names the pass's transcript, `<passId>.json`."),
  model: external_exports.string().min(1),
  maxTurns: external_exports.number().int().positive(),
  workspace: external_exports.string().min(1).describe("The case worktree the session runs from."),
  contextDir: external_exports.string().min(1).describe("The directory the reviewer reads its context from, added to the session."),
  prompt: external_exports.string().min(1),
  schema: external_exports.record(external_exports.string(), external_exports.unknown()).describe("The JSON Schema the structured review must satisfy.")
});
var ClaudeCliSessionPropsSchema = external_exports.object({
  claudeBin: external_exports.string().min(1),
  timeoutMs: external_exports.number().int().positive().describe("Wall-clock limit for one session."),
  outDir: external_exports.string().min(1).describe("Holds `<case>/<run>/<passId>.json` for every session.")
});
var ClaudeCliSession = class {
  props;
  constructor(props) {
    this.props = ClaudeCliSessionPropsSchema.parse(props);
  }
  async run(request) {
    const { caseId, run, passId, model, maxTurns, workspace, contextDir, prompt, schema } = ReviewerSessionRequestSchema.parse(request);
    const { claudeBin, timeoutMs, outDir } = this.props;
    const output = await new ExecFileClaudeProcess({ claudeBin }).run({
      args: [
        "-p",
        "--output-format",
        "stream-json",
        "--verbose",
        "--model",
        model,
        "--max-turns",
        String(maxTurns),
        "--add-dir",
        contextDir,
        "--json-schema",
        JSON.stringify(schema),
        "--allowed-tools",
        REVIEWER_ALLOWED_TOOLS.join(","),
        "--disallowed-tools",
        REVIEWER_DISALLOWED_TOOLS.join(","),
        "--setting-sources",
        "project,local"
      ],
      stdin: prompt,
      cwd: workspace,
      timeoutMs
    });
    const runDir = join10(outDir, caseId, String(run));
    mkdirSync6(runDir, { recursive: true });
    const executionFile = join10(runDir, `${passId}.json`);
    writeFileSync5(executionFile, JSON.stringify(StreamTranscriptSchema.parse(output.stdout)));
    return { executionFile, timedOut: output.timedOut };
  }
};

// src/eval/services/eval-runner/offline-eval-runner.ts
import { mkdirSync as mkdirSync7, renameSync, writeFileSync as writeFileSync6 } from "node:fs";
import { dirname as dirname3 } from "node:path";
var OfflineEvalRunnerPropsSchema = external_exports.object({
  store: external_exports.custom((value) => typeof value === "object" && value !== null).describe("The cases to review."),
  builder: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Rebuilds each case's head."),
  gatherer: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Writes each review's context from git."),
  source: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Who reviews each case."),
  judge: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Decides whether a finding describes a planted issue, filing each verdict under the case being scored."),
  lineWindow: external_exports.number().int().min(0).describe("How close to an issue a finding must anchor to be offered to the judge."),
  runs: external_exports.array(external_exports.number().int().min(0)).min(1).describe("The zero-based repeats to run, in order."),
  caseIds: external_exports.array(external_exports.string().min(1)).min(1).optional().describe("Reviews exactly these cases, in this order, instead of every case in the store."),
  caseLimit: external_exports.number().int().positive().optional().describe("Reviews only the first N of the selected cases."),
  costCapUsd: external_exports.number().positive().optional().describe("No new review starts once the sessions and judge calls so far have cost this much. A session that timed out or ended with no result message reports no cost and is not counted."),
  reportFile: external_exports.string().min(1).optional().describe("Where the report is saved after every case and again at the end, so a run that is cancelled or times out leaves a partial report marked interrupted."),
  meta: external_exports.custom((value) => typeof value === "object" && value !== null).describe("What the run was configured with.")
});
var OfflineEvalRunner = class {
  props;
  scorer;
  built = /* @__PURE__ */ new Map();
  constructor(props) {
    this.props = OfflineEvalRunnerPropsSchema.parse(props);
    this.scorer = new ReviewEvalScorer({ judge: this.props.judge, lineWindow: this.props.lineWindow });
  }
  async run() {
    const caseIds = (this.props.caseIds ?? this.props.store.ids()).slice(0, this.props.caseLimit);
    const cases = [];
    let costUsd = 0;
    let stopReason;
    for (const run of this.props.runs) {
      for (const caseId of caseIds) {
        if (stopReason === void 0 && this.props.costCapUsd !== void 0 && costUsd + this.props.judge.spentUsd() >= this.props.costCapUsd) stopReason = "cost-cap";
        if (stopReason !== void 0) break;
        const outcome = await this.review(caseId, run);
        cases.push(outcome.entry);
        costUsd += outcome.costUsd;
        if (outcome.entry.usageLimit !== void 0) stopReason = "usage-limit";
        if (stopReason === void 0) this.save(reportAssembler.assemble({ cases, meta: this.props.meta, stopReason: "interrupted" }));
      }
      if (stopReason !== void 0) break;
    }
    const report = reportAssembler.assemble({ cases, meta: this.props.meta, stopReason });
    this.save(report);
    return report;
  }
  save(report) {
    const { reportFile } = this.props;
    if (reportFile === void 0) return;
    mkdirSync7(dirname3(reportFile), { recursive: true });
    const partial = `${reportFile}.partial`;
    writeFileSync6(partial, `${JSON.stringify(EvalReportWireSchema.parse(report), null, 2)}
`);
    renameSync(partial, reportFile);
  }
  async review(caseId, run) {
    const plantedCase = this.props.store.load(caseId);
    const built = this.built.get(caseId) ?? this.props.builder.build(caseId);
    this.built.set(caseId, built);
    const base = { dataset: plantedCase.eval.dataset, caseId, run, reviewer: this.props.source.reviewer };
    const gathered = this.props.gatherer.gather({ plantedCase, built, run });
    if (gathered.incompleteReason !== "") return { entry: { ...base, valid: false, problems: [gathered.incompleteReason] }, costUsd: 0 };
    const attempt = await this.props.source.obtain({ plantedCase, built, gathered, run });
    if (!attempt.valid) return { entry: this.invalid(base, attempt.problems, attempt.usageLimit), costUsd: attempt.costUsd ?? 0 };
    this.props.judge.enterCase({ dataset: base.dataset, caseId, run });
    try {
      const score = await this.scorer.score(plantedCase.eval, attempt.review, { cost_usd: attempt.costUsd ?? 0, duration_ms: attempt.durationMs ?? 0 });
      this.props.judge.commitCase();
      return { entry: { ...base, valid: true, problems: [], ...this.unknownFlags(attempt), proposedOutcome: attempt.review.outcome, score }, costUsd: attempt.costUsd ?? 0 };
    } catch (error) {
      if (error instanceof JudgeUsageLimitError) return { entry: this.invalid(base, [error.message], error.usageLimit), costUsd: attempt.costUsd ?? 0 };
      if (error instanceof JudgeFailedError) return { entry: this.invalid(base, [error.message], void 0), costUsd: attempt.costUsd ?? 0 };
      throw error;
    }
  }
  unknownFlags(attempt) {
    return {
      ...attempt.costUsd === void 0 ? { costUnknown: true } : {},
      ...attempt.durationMs === void 0 ? { durationUnknown: true } : {}
    };
  }
  invalid(base, problems, usageLimit) {
    if (usageLimit === void 0) return { ...base, valid: false, problems };
    return {
      ...base,
      valid: false,
      problems,
      usageLimit
    };
  }
};

// src/eval/services/judge/recording-judge.ts
import { appendFileSync as appendFileSync2, mkdirSync as mkdirSync8 } from "node:fs";
import { dirname as dirname4 } from "node:path";

// src/eval/schemas/judgement-line/judgement-line-schema.ts
var JudgementLineWireSchema = external_exports.object({
  dataset: external_exports.string(),
  caseId: external_exports.string(),
  run: external_exports.number().int().min(0),
  issueId: external_exports.string(),
  issuePath: external_exports.string(),
  issueStartLine: external_exports.number().optional(),
  issueLine: external_exports.number(),
  issueDescription: external_exports.string(),
  findingPath: external_exports.string(),
  findingStartLine: external_exports.number().optional(),
  findingLine: external_exports.number(),
  findingSubject: external_exports.string(),
  findingDiscussion: external_exports.string(),
  findingDetails: external_exports.string(),
  same: external_exports.boolean(),
  reason: external_exports.string(),
  judgeModel: external_exports.string(),
  judgePromptSha256: external_exports.string()
}).transform((line) => ({
  dataset: line.dataset,
  case_id: line.caseId,
  run: line.run,
  issue_id: line.issueId,
  issue_path: line.issuePath,
  ...line.issueStartLine === void 0 ? {} : { issue_start_line: line.issueStartLine },
  issue_line: line.issueLine,
  issue_description: line.issueDescription,
  finding_path: line.findingPath,
  ...line.findingStartLine === void 0 ? {} : { finding_start_line: line.findingStartLine },
  finding_line: line.findingLine,
  finding_subject: line.findingSubject,
  finding_discussion: line.findingDiscussion,
  finding_details: line.findingDetails,
  same: line.same,
  reason: line.reason,
  judge_model: line.judgeModel,
  judge_prompt_sha256: line.judgePromptSha256
}));

// src/eval/services/judge/recording-judge.ts
var RecordingJudgePropsSchema = external_exports.object({
  judge: external_exports.custom((value) => typeof value === "object" && value !== null).describe("The judge whose verdicts are kept."),
  file: external_exports.string().min(1).describe("The JSON Lines file every verdict is appended to."),
  judgeModel: external_exports.string().min(1).describe("The model the wrapped judge runs, recorded on every line."),
  judgePromptSha256: external_exports.string().min(1).describe("The sha256 of the judge prompt the wrapped judge uses, recorded on every line.")
});
var RecordingJudge = class {
  props;
  current;
  pending = [];
  constructor(props) {
    this.props = RecordingJudgePropsSchema.parse(props);
  }
  enterCase(origin) {
    this.current = origin;
    this.pending = [];
  }
  commitCase() {
    if (this.pending.length === 0) return;
    mkdirSync8(dirname4(this.props.file), { recursive: true });
    appendFileSync2(this.props.file, this.pending.join(""));
    this.pending = [];
  }
  spentUsd() {
    return this.props.judge.spentUsd();
  }
  async judge(issue, finding) {
    if (this.current === void 0) throw new JudgementCaseMissingError({ issueId: issue.id });
    const verdict = await this.props.judge.judge(issue, finding);
    const line = JudgementLineWireSchema.parse({
      ...this.current,
      issueId: issue.id,
      issuePath: issue.path,
      issueStartLine: issue.start_line,
      issueLine: issue.line,
      issueDescription: issue.description,
      findingPath: finding.path,
      findingStartLine: finding.start_line,
      findingLine: finding.line,
      findingSubject: finding.subject,
      findingDiscussion: finding.discussion,
      findingDetails: finding.details,
      same: verdict.same,
      reason: verdict.reason,
      judgeModel: this.props.judgeModel,
      judgePromptSha256: this.props.judgePromptSha256
    });
    this.pending.push(`${JSON.stringify(line)}
`);
    return verdict;
  }
};

// src/eval/services/review-sources/claude-review-source.ts
import { readFileSync as readFileSync9 } from "node:fs";
var ClaudeReviewSourcePropsSchema = external_exports.object({
  session: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Runs each review pass on a case.")
});
var ClaudeReviewSource = class {
  reviewer = "claude";
  props;
  constructor(props) {
    this.props = ClaudeReviewSourcePropsSchema.parse(props);
  }
  /** The action runs its lens steps only when the primary step succeeded, so the lenses run only after a primary that finished with a readable result. */
  async obtain(request) {
    const { gathered } = request;
    const [primary, ...lenses] = gathered.passes;
    if (primary === void 0) return { valid: false, problems: ["the gather planned no review pass"] };
    const sessions = [await this.runPass(request, primary)];
    const primaryRead = this.readPasses([primary], sessions);
    const primarySucceeded = !sessions[0]?.timedOut && primaryRead.ok;
    if (primarySucceeded) for (const lens of lenses) sessions.push(await this.runPass(request, lens));
    const ran = gathered.passes.slice(0, sessions.length);
    const read = ran.length === 1 ? primaryRead : this.readPasses(ran, sessions);
    const timedOut = ran.filter((_, index) => sessions[index]?.timedOut);
    if (timedOut.length > 0) return this.timeout({ read, timedOut });
    if (!read.ok) return this.failure(read);
    try {
      const validated = reviewValidator.validate({
        output: read.output,
        openFindingIds: [],
        tierA: gathered.tierA,
        charters: gathered.charters,
        requireFileCoverage: gathered.requireFileCoverage,
        changedPaths: gathered.changedPaths
      });
      if (validated.problems.length > 0) return { valid: false, problems: validated.problems, costUsd: read.totalCostUsd };
      return { valid: true, review: validated.review, costUsd: read.totalCostUsd, durationMs: read.durationMs };
    } catch (error) {
      if (!(error instanceof ZodError)) throw error;
      return { valid: false, problems: [`the review result was rejected: ${error.message}`], costUsd: read.totalCostUsd };
    }
  }
  runPass(request, pass) {
    const { plantedCase, built, gathered, run } = request;
    return this.props.session.run({
      caseId: plantedCase.eval.id,
      run,
      passId: pass.id,
      model: pass.model,
      maxTurns: pass.maxTurns,
      workspace: built.workspace,
      contextDir: gathered.contextDir,
      prompt: readFileSync9(pass.promptFile, "utf8"),
      schema: gathered.schema
    });
  }
  readPasses(passes, sessions) {
    return ensembleReview.read({ transcripts: passes.map((pass, index) => ({ passId: pass.id, lens: pass.lens, file: sessions[index]?.executionFile ?? "" })) });
  }
  /** A session the wall-clock limit interrupted fails the run even when its transcript reads as a review, as the action's step would. */
  timeout(request) {
    const { read, timedOut } = request;
    const problems = timedOut.map((pass) => `${pass.lens === void 0 ? "the review session" : `${pass.id} (${pass.lens})`} outlived its wall-clock limit`);
    const failure = { valid: false, problems, costUsd: read.totalCostUsd };
    return !read.ok && read.usageLimit !== void 0 ? { ...failure, usageLimit: read.usageLimit } : failure;
  }
  failure(read) {
    const problems = read.problems.length > 0 ? read.problems : ["the review session stopped at a Claude usage limit"];
    const failure = { valid: false, problems, costUsd: read.totalCostUsd };
    return read.usageLimit === void 0 ? failure : { ...failure, usageLimit: read.usageLimit };
  }
};

// src/eval/services/review-sources/empty-review-source.ts
var EmptyReviewSource = class {
  reviewer = "empty";
  async obtain(request) {
    const review = {
      contract_version: 1,
      schema_revision: 1,
      head_sha: request.built.headSha,
      summary: "The empty reviewer reports nothing.",
      outcome: "APPROVED",
      outcome_reason: "The empty reviewer reports no findings.",
      review_complete: true,
      remaining_risk: "Everything: nothing was reviewed.",
      findings: [],
      prior_findings: []
    };
    return { valid: true, review, costUsd: 0, durationMs: 0 };
  }
};

// src/eval/services/review-sources/oracle-review-source.ts
var OracleReviewSource = class _OracleReviewSource {
  static subjectLimit = 400;
  reviewer = "oracle";
  async obtain(request) {
    const { issues } = request.plantedCase.eval;
    const review = reviewContract.parse({
      contract_version: 1,
      schema_revision: 1,
      head_sha: request.built.headSha,
      summary: "The oracle reviewer reports every planted issue.",
      outcome: issues.length === 0 ? "APPROVED" : "CHANGES_NEEDED",
      outcome_reason: "The oracle reports each planted issue as a blocking finding.",
      review_complete: true,
      remaining_risk: "Only the planted issues are reported.",
      findings: issues.map((issue) => this.finding(issue)),
      prior_findings: []
    });
    return { valid: true, review, costUsd: 0, durationMs: 0 };
  }
  finding(issue) {
    return {
      label: "issue",
      type: "fix",
      blocking: true,
      severity: issue.severity ?? "major",
      path: issue.path,
      line: issue.line,
      start_line: issue.start_line,
      category: issue.category,
      subject: (issue.description.split("\n")[0] ?? "").slice(0, _OracleReviewSource.subjectLimit),
      discussion: issue.description,
      details: issue.description,
      resolved_when: "The defect described in this finding is fixed."
    };
  }
};

// src/eval/services/eval-command/eval-command.ts
var EnvironmentEvalCommandPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the evaluation's inputs come from.")
});
var EnvironmentEvalCommand = class {
  props;
  constructor(props) {
    this.props = EnvironmentEvalCommandPropsSchema.parse(props);
  }
  async run() {
    const input = this.props.environment.evalInput();
    const outDir = resolve6(input.EVAL_OUT_DIR);
    const kitHome = resolve6(input.KIT_HOME);
    const claudeBin = input.EVAL_CLAUDE_BIN;
    const reportFile = join11(outDir, "eval-report.json");
    mkdirSync9(outDir, { recursive: true });
    const store = new DirectoryCaseStore({ directory: resolve6(input.EVAL_CASES_DIR) });
    const claudeVersion = (await new ExecFileClaudeProcess({ claudeBin }).run({ args: ["--version"], stdin: "", timeoutMs: 3e4 })).stdout.trim();
    const runner = new OfflineEvalRunner({
      store,
      builder: new CachedClonePlantedCaseBuilder({ store, cacheDir: resolve6(input.EVAL_CACHE_DIR), gitPassthrough: { PATH: input.PATH, HOME: input.HOME } }),
      gatherer: new GitCaseContextGatherer({
        kitHome,
        outDir,
        contextPath: input.EVAL_CONTEXT_PATH,
        maxChangedLines: input.EVAL_MAX_CHANGED_LINES,
        requireFileCoverage: input.EVAL_REQUIRE_FILE_COVERAGE,
        passSettings: {
          model: input.EVAL_MODEL,
          maxTurns: input.EVAL_MAX_TURNS,
          lenses: input.EVAL_ENSEMBLE_LENSES,
          lensModel: input.EVAL_LENS_MODEL,
          lensMaxTurns: input.EVAL_LENS_MAX_TURNS
        }
      }),
      source: this.source(input, outDir),
      judge: new RecordingJudge({
        judge: new ClaudeCliJudge({ claudeBin, model: input.EVAL_JUDGE_MODEL, kitHome }),
        file: join11(outDir, "judgements.jsonl"),
        judgeModel: input.EVAL_JUDGE_MODEL,
        judgePromptSha256: promptDigest.sha256(join11(kitHome, "prompts", "judge.md"))
      }),
      lineWindow: input.EVAL_LINE_WINDOW,
      runs: input.EVAL_REPEAT_INDEX === void 0 ? Array.from({ length: input.EVAL_REPEATS }, (_, run) => run) : [input.EVAL_REPEAT_INDEX],
      caseIds: input.EVAL_CASE_IDS,
      caseLimit: input.EVAL_CASE_LIMIT,
      costCapUsd: input.EVAL_COST_CAP_USD,
      reportFile,
      meta: {
        reviewer: input.EVAL_REVIEWER,
        ...input.EVAL_REVIEWER === "claude" ? { model: input.EVAL_MODEL } : {},
        judgeModel: input.EVAL_JUDGE_MODEL,
        judgePromptSha256: promptDigest.sha256(join11(kitHome, "prompts", "judge.md")),
        reviewerPromptSha256: promptDigest.sha256(reviewerPrompt.promptFiles(kitHome).reviewer),
        claudeCodeVersion: claudeVersion,
        requireFileCoverage: input.EVAL_REQUIRE_FILE_COVERAGE,
        ...this.lensMeta(input, kitHome),
        commit: new LocalWorkspaceGit({ cwd: process.cwd() }).run(["rev-parse", "HEAD"])
      }
    });
    const report = await runner.run();
    process.stdout.write(this.summary(report, reportFile));
    const everyRunInvalid = report.cases.length > 0 && report.invalidRuns === report.cases.length;
    return report.meta.stopReason === "usage-limit" || everyRunInvalid ? 1 : 0;
  }
  lensMeta(input, kitHome) {
    if (input.EVAL_REVIEWER !== "claude" || input.EVAL_ENSEMBLE_LENSES.length === 0) return { ensembleLenses: [] };
    const files = reviewerPrompt.promptFiles(kitHome);
    return {
      ensembleLenses: input.EVAL_ENSEMBLE_LENSES,
      lensModel: input.EVAL_LENS_MODEL ?? input.EVAL_MODEL,
      lensMaxTurns: input.EVAL_LENS_MAX_TURNS ?? input.EVAL_MAX_TURNS,
      lensTemplateSha256: promptDigest.sha256(files.lensTemplate),
      lensPromptSha256: Object.fromEntries(input.EVAL_ENSEMBLE_LENSES.map((lens) => [lens, promptDigest.sha256(files.lensFocus(lens))]))
    };
  }
  source(input, outDir) {
    if (input.EVAL_REVIEWER === "oracle") return new OracleReviewSource();
    if (input.EVAL_REVIEWER === "empty") return new EmptyReviewSource();
    return new ClaudeReviewSource({
      session: new ClaudeCliSession({
        claudeBin: input.EVAL_CLAUDE_BIN,
        timeoutMs: input.EVAL_SESSION_TIMEOUT_SECONDS * 1e3,
        outDir
      })
    });
  }
  summary(report, file) {
    const reasons = report.meta.stopReason === void 0 ? "" : ` (stopped: ${report.meta.stopReason})`;
    return `Reviewed ${report.cases.length} runs, ${report.invalidRuns} invalid${reasons}. Report: ${file}
`;
  }
};

// src/eval/services/eval-command/mode-eval-command.ts
var CommandSchema = external_exports.custom((value) => typeof value === "object" && value !== null);
var EnvironmentModeEvalCommandPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where `EVAL_MODE` comes from."),
  plan: CommandSchema.describe("Lists the shards of a sharded run."),
  run: CommandSchema.describe("Reviews the selected cases."),
  aggregate: CommandSchema.describe("Merges the shard reports."),
  sample: CommandSchema.describe("Draws the judge pairs a human labels."),
  label: CommandSchema.describe("Records a human's answers for the sampled pairs."),
  agree: CommandSchema.describe("Measures the judge's agreement with the human labels."),
  rejudge: CommandSchema.describe("Runs the current judge over the labelled pairs.")
});
var EnvironmentModeEvalCommand = class {
  props;
  constructor(props) {
    this.props = EnvironmentModeEvalCommandPropsSchema.parse(props);
  }
  async run() {
    const { EVAL_MODE: mode } = this.props.environment.evalInput();
    if (mode === "plan") return this.props.plan.run();
    if (mode === "aggregate") return this.props.aggregate.run();
    if (mode === "sample") return this.props.sample.run();
    if (mode === "label") return this.props.label.run();
    if (mode === "agree") return this.props.agree.run();
    if (mode === "rejudge") return this.props.rejudge.run();
    return this.props.run.run();
  }
};

// src/eval/sharding/services/plan-eval-command/plan-eval-command.ts
import { appendFileSync as appendFileSync3, existsSync as existsSync7 } from "node:fs";
import { resolve as resolve7 } from "node:path";

// src/eval/sharding/schemas/shard-matrix/shard-matrix-schema.ts
var ShardMatrixWireSchema = external_exports.custom((value) => typeof value === "object" && value !== null).transform((plan) => ({
  include: plan.shards.map((shard) => ({
    index: shard.index,
    repeat: shard.repeat,
    case_ids: shard.caseIds.join(","),
    cost_cap_usd: shard.costCapUsd === void 0 ? "" : String(shard.costCapUsd)
  }))
}));

// src/eval/sharding/services/plan-eval-command/plan-eval-command-errors.ts
var DuplicateCaseIdsErrorPropsSchema = external_exports.object({ caseIds: external_exports.array(external_exports.string()).min(1) });
var DuplicateCaseIdsError = class extends Error {
  constructor(props) {
    const { caseIds } = DuplicateCaseIdsErrorPropsSchema.parse(props);
    super(`EVAL_CASE_IDS lists these cases more than once: ${caseIds.join(", ")}`);
    this.name = "DuplicateCaseIdsError";
  }
};

// src/eval/sharding/services/shard-planner/shard-planner-errors.ts
var ShardLimitExceededErrorPropsSchema = external_exports.object({ shardCount: external_exports.number(), limit: external_exports.number() });
var ShardLimitExceededError = class extends Error {
  constructor(props) {
    const { shardCount, limit } = ShardLimitExceededErrorPropsSchema.parse(props);
    super(`the plan needs ${shardCount} shards but a matrix holds at most ${limit}; lower the repeats or raise the shard size`);
    this.name = "ShardLimitExceededError";
  }
};
var NoCasesToPlanErrorPropsSchema = external_exports.object({ directory: external_exports.string() });
var NoCasesToPlanError = class extends Error {
  constructor(props) {
    const { directory } = NoCasesToPlanErrorPropsSchema.parse(props);
    super(`no cases found under ${directory}`);
    this.name = "NoCasesToPlanError";
  }
};
var CostCapTooSmallErrorPropsSchema = external_exports.object({ costCapUsd: external_exports.number(), shardCount: external_exports.number() });
var CostCapTooSmallError = class extends Error {
  constructor(props) {
    const { costCapUsd, shardCount } = CostCapTooSmallErrorPropsSchema.parse(props);
    super(`a cost cap of ${costCapUsd} USD leaves less than a cent for each of ${shardCount} shards`);
    this.name = "CostCapTooSmallError";
  }
};

// src/eval/sharding/services/shard-planner/shard-planner.ts
var ShardPlanRequestSchema = external_exports.object({
  caseIds: external_exports.array(external_exports.string().min(1)).min(1).describe("The cases to review, in the order they are chunked."),
  repeats: external_exports.number().int().positive().describe("How many times each case is reviewed."),
  shardMaxRuns: external_exports.number().int().positive().describe("The most case reviews one shard performs."),
  maxParallel: external_exports.number().int().positive().describe("How many shard jobs may run at once."),
  costCapUsd: external_exports.number().positive().optional().describe("The cost cap of the whole run, split evenly across the shards.")
});
var ChunkedShardPlanner = class _ChunkedShardPlanner {
  static matrixLimit = 256;
  plan(request) {
    const { caseIds, repeats, shardMaxRuns, maxParallel, costCapUsd } = ShardPlanRequestSchema.parse(request);
    const chunks = this.chunks(caseIds, shardMaxRuns);
    const shardCount = chunks.length * repeats;
    if (shardCount > _ChunkedShardPlanner.matrixLimit) throw new ShardLimitExceededError({ shardCount, limit: _ChunkedShardPlanner.matrixLimit });
    const share = costCapUsd === void 0 ? void 0 : Math.floor(costCapUsd / shardCount * 100) / 100;
    if (costCapUsd !== void 0 && share === 0) throw new CostCapTooSmallError({ costCapUsd, shardCount });
    const shards = Array.from({ length: shardCount }, (_, index) => ({
      index,
      repeat: Math.floor(index / chunks.length),
      caseIds: chunks[index % chunks.length] ?? [],
      ...share === void 0 ? {} : { costCapUsd: share }
    }));
    return { shards, maxParallel };
  }
  chunks(caseIds, shardMaxRuns) {
    const chunkCount = Math.ceil(caseIds.length / shardMaxRuns);
    const base = Math.floor(caseIds.length / chunkCount);
    const larger = caseIds.length % chunkCount;
    let start = 0;
    return Array.from({ length: chunkCount }, (_, chunk) => {
      const end = start + base + (chunk < larger ? 1 : 0);
      const ids = caseIds.slice(start, end);
      start = end;
      return ids;
    });
  }
};
var shardPlanner = new ChunkedShardPlanner();

// src/eval/sharding/services/plan-eval-command/plan-eval-command.ts
var DirectoryPlanEvalCommandPropsSchema = external_exports.object({
  environment: external_exports.custom((value) => typeof value === "object" && value !== null).describe("Where the repeats, case selection, shard size and cost cap come from.")
});
var DirectoryPlanEvalCommand = class {
  props;
  constructor(props) {
    this.props = DirectoryPlanEvalCommandPropsSchema.parse(props);
  }
  async run() {
    const input = this.props.environment.evalInput();
    const directory = resolve7(input.EVAL_CASES_DIR);
    const available = existsSync7(directory) ? new DirectoryCaseStore({ directory }).ids() : [];
    const selected = input.EVAL_CASE_IDS ?? available;
    const duplicates = [...new Set(selected.filter((caseId, index) => selected.indexOf(caseId) !== index))];
    if (duplicates.length > 0) throw new DuplicateCaseIdsError({ caseIds: duplicates });
    const unknown = selected.find((caseId) => !available.includes(caseId));
    if (unknown !== void 0) throw new UnknownCaseError({ caseId: unknown, directory });
    const caseIds = selected.slice(0, input.EVAL_CASE_LIMIT);
    if (caseIds.length === 0) throw new NoCasesToPlanError({ directory });
    external_exports.array(SlugSchema).parse(caseIds);
    const plan = shardPlanner.plan({
      caseIds,
      repeats: input.EVAL_REPEATS,
      shardMaxRuns: Math.max(1, Math.floor(input.EVAL_SHARD_MAX_RUNS / input.EVAL_PASSES)),
      maxParallel: input.EVAL_MAX_PARALLEL,
      costCapUsd: input.EVAL_COST_CAP_USD
    });
    const outputs = [
      `matrix=${JSON.stringify(ShardMatrixWireSchema.parse(plan))}`,
      `shard-count=${plan.shards.length}`,
      `max-parallel=${plan.maxParallel}`,
      ""
    ].join("\n");
    if (input.GITHUB_OUTPUT === void 0) process.stdout.write(outputs);
    else appendFileSync3(input.GITHUB_OUTPUT, outputs);
    process.stdout.write(`Planned ${plan.shards.length} shards over ${caseIds.length} cases and ${input.EVAL_REPEATS} repeats, ${plan.maxParallel} at a time.
`);
    return 0;
  }
};

// src/eval.ts
var environment = new ProcessEvalEnvironment();
process.exit(
  await new EnvironmentModeEvalCommand({
    environment,
    plan: new DirectoryPlanEvalCommand({ environment }),
    run: new EnvironmentEvalCommand({ environment }),
    aggregate: new DirectoryAggregateEvalCommand({ environment }),
    sample: new JudgementSampleEvalCommand({ environment }),
    label: new StdinLabelEvalCommand({ environment }),
    agree: new FileAgreeEvalCommand({ environment }),
    rejudge: new ClaudeRejudgeEvalCommand({ environment })
  }).run()
);
