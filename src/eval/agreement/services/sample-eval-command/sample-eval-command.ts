import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import type { SampledPair } from "#src/eval/agreement/models/sampled-pair/sampled-pair.js";
import { PairVerdictWireSchema } from "#src/eval/agreement/schemas/judge-verdict/judge-verdict-schema.js";
import { JudgementRecordSchema } from "#src/eval/agreement/schemas/judgement-record/judgement-record-schema.js";
import { LabelPairWireSchema } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";
import { MixedJudgesError } from "#src/eval/agreement/services/agree-eval-command/agree-eval-command-errors.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { SeededPairSampler } from "#src/eval/agreement/services/pair-sampler/pair-sampler.js";
import { LabelsAlreadyExistError } from "#src/eval/agreement/services/sample-eval-command/sample-eval-command-errors.js";
import type { EvalCommand } from "#src/eval/services/eval-command/eval-command.js";

const JudgementSampleEvalCommandPropsSchema = z.object({
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where the judgements path, labels paths, seed and sample shape come from."),
});
export type JudgementSampleEvalCommandProps = z.input<typeof JudgementSampleEvalCommandPropsSchema>;

/**
 * The `sample` mode: draws the pairs to label from `judgements.jsonl`. The labels file gets the pairs with no verdict, so a
 * human labels blind, and the judge's verdicts go to the sidecar file. It never overwrites an existing labels file, and throws `MixedJudgesError` before writing anything when the judgements come from more than one judge model or prompt, which a changed `EVAL_JUDGE_MODEL` or `prompts/judge.md` leaves in an appended file.
 */
export class JudgementSampleEvalCommand implements EvalCommand {
  private readonly props: z.output<typeof JudgementSampleEvalCommandPropsSchema>;

  constructor(props: JudgementSampleEvalCommandProps) {
    this.props = JudgementSampleEvalCommandPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    const input = this.props.environment.evalInput();
    const labelsPath = resolve(input.EVAL_LABELS_PATH);
    if (existsSync(labelsPath)) throw new LabelsAlreadyExistError({ path: labelsPath });

    const records = jsonlFile.read(resolve(input.EVAL_JUDGEMENTS_PATH), JudgementRecordSchema);
    const judges = [...new Set(records.map((record) => `${record.judgeModel} (prompt sha256 ${record.judgePromptSha256})`))];
    if (judges.length > 1) throw new MixedJudgesError({ judges });

    const sample = new SeededPairSampler({ seed: input.EVAL_SAMPLE_SEED, size: input.EVAL_SAMPLE_SIZE, minHardPairs: input.EVAL_MIN_HARD_PAIRS, lineWindow: input.EVAL_LINE_WINDOW }).sample(records);

    jsonlFile.write(resolve(input.EVAL_VERDICTS_PATH), sample.map((pair) => this.verdict(pair)));
    jsonlFile.write(labelsPath, sample.map((pair) => this.label(pair)));

    process.stdout.write(this.summary(sample, labelsPath, resolve(input.EVAL_VERDICTS_PATH)));
    return 0;
  }

  private label(pair: SampledPair): unknown {
    const { record } = pair;
    return LabelPairWireSchema.parse({
      pairId: pair.pairId,
      dataset: record.dataset,
      caseId: record.caseId,
      issue: { id: record.issueId, path: record.issuePath, startLine: record.issueStartLine, line: record.issueLine, description: record.issueDescription },
      finding: { path: record.findingPath, startLine: record.findingStartLine, line: record.findingLine, subject: record.findingSubject, discussion: record.findingDiscussion, details: record.findingDetails },
      humanSame: null,
      humanNote: "",
    });
  }

  private verdict(pair: SampledPair): unknown {
    const { record } = pair;
    return PairVerdictWireSchema.parse({ pairId: pair.pairId, judgeSame: record.same, judgeReason: record.reason, judgeModel: record.judgeModel, judgePromptSha256: record.judgePromptSha256 });
  }

  private summary(sample: readonly SampledPair[], labelsPath: string, verdictsPath: string): string {
    const same = sample.filter((pair) => pair.record.same).length;
    const hard = sample.filter((pair) => pair.hard).length;
    const cases = new Set(sample.map((pair) => pair.record.caseId)).size;
    return `Sampled ${sample.length} pairs (${same} judged same, ${sample.length - same} judged different, ${hard} hard) from ${cases} cases.\nLabels: ${labelsPath}\nJudge verdicts (do not open before labelling): ${verdictsPath}\n`;
  }
}
