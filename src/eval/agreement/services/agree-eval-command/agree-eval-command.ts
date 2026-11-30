import { resolve } from "node:path";
import { z } from "zod";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import type { LabelledPair } from "#src/eval/agreement/models/labelled-pair/labelled-pair.js";
import { AgreementResultWireSchema } from "#src/eval/agreement/schemas/agreement-result/agreement-result-schema.js";
import type { Disagreement } from "#src/eval/agreement/schemas/disagreement/disagreement-schema.js";
import { MixedJudgesError } from "#src/eval/agreement/schemas/judgement-record/judgement-record-errors.js";
import { PairVerdictSchema, type PairVerdict } from "#src/eval/agreement/schemas/pair-verdict/pair-verdict-schema.js";
import { VerdictMissingError } from "#src/eval/agreement/services/agree-eval-command/agree-eval-command-errors.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { agreementPublisher } from "#src/eval/agreement/services/judge-agreement/agreement-publisher.js";
import { labelledPairs } from "#src/eval/agreement/services/labelled-pairs/labelled-pairs.js";
import type { EvalCommand } from "#src/eval/services/eval-command/eval-command.js";

const FileAgreeEvalCommandPropsSchema = z.object({
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where the labels, sidecar and result paths and the threshold come from."),
});
export type FileAgreeEvalCommandProps = z.input<typeof FileAgreeEvalCommandPropsSchema>;

interface JudgedPair {
  pair: LabelledPair;
  verdict: PairVerdict;
}

/**
 * The `agree` mode: compares the human labels with the verdicts the judge recorded, prints raw agreement, Cohen's kappa,
 * the confusion matrix and the disagreements, and writes the result with the judge model and judge-prompt sha256. It
 * throws `UnlabelledPairsError` while any pair is unlabelled, and exits 1 when raw agreement is below the threshold.
 */
export class FileAgreeEvalCommand implements EvalCommand {
  private readonly props: z.output<typeof FileAgreeEvalCommandPropsSchema>;

  constructor(props: FileAgreeEvalCommandProps) {
    this.props = FileAgreeEvalCommandPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    const input = this.props.environment.evalInput();
    const verdictsPath = resolve(input.EVAL_VERDICTS_PATH);
    const resultPath = resolve(input.EVAL_AGREEMENT_PATH);

    const judged = this.join(labelledPairs.load(resolve(input.EVAL_LABELS_PATH)), jsonlFile.read(verdictsPath, PairVerdictSchema), verdictsPath);
    const judge = this.judgeOf(judged);

    return agreementPublisher.publish({
      ...judge,
      ratings: judged.map(({ pair, verdict }) => ({ pairId: pair.pairId, humanSame: pair.humanSame, judgeSame: verdict.judgeSame })),
      disagreements: judged.filter(({ pair, verdict }) => pair.humanSame !== verdict.judgeSame).map((entry) => this.disagreement(entry)),
      threshold: input.EVAL_AGREEMENT_THRESHOLD,
      resultPath,
      resultSchema: AgreementResultWireSchema,
    });
  }

  private join(labelled: readonly LabelledPair[], verdicts: readonly PairVerdict[], path: string): JudgedPair[] {
    const byId = new Map(verdicts.map((verdict) => [verdict.pairId, verdict]));
    return labelled.map((pair) => {
      const verdict = byId.get(pair.pairId);
      if (verdict === undefined) throw new VerdictMissingError({ pairId: pair.pairId, path });
      return { pair, verdict };
    });
  }

  private judgeOf(judged: readonly JudgedPair[]): { judgeModel: string; judgePromptSha256: string } {
    const judges = [...new Set(judged.map(({ verdict }) => `${verdict.judgeModel} (prompt sha256 ${verdict.judgePromptSha256})`))];
    if (judges.length > 1) throw new MixedJudgesError({ judges });

    const [first] = judged;
    return { judgeModel: first?.verdict.judgeModel ?? "", judgePromptSha256: first?.verdict.judgePromptSha256 ?? "" };
  }

  private disagreement({ pair, verdict }: JudgedPair): Disagreement {
    return { pairId: pair.pairId, caseId: pair.caseId, humanSame: pair.humanSame, judgeSame: verdict.judgeSame, humanNote: pair.humanNote, judgeReason: verdict.judgeReason };
  }
}
