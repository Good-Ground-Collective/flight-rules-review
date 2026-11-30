import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { z } from "zod";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import type { LabelledPair } from "#src/eval/agreement/models/labelled-pair/labelled-pair.js";
import type { Disagreement } from "#src/eval/agreement/schemas/agreement-result/agreement-result-schema.js";
import { RejudgeResultWireSchema } from "#src/eval/agreement/schemas/rejudge-result/rejudge-result-schema.js";
import { agreementReport } from "#src/eval/agreement/services/agreement-report/agreement-report.js";
import { judgeAgreement } from "#src/eval/agreement/services/judge-agreement/judge-agreement.js";
import { labelledPairs } from "#src/eval/agreement/services/labelled-pairs/labelled-pairs.js";
import type { EvalCommand } from "#src/eval/services/eval-command/eval-command.js";
import { ClaudeCliJudge } from "#src/eval/services/judge/claude-cli-judge.js";
import { promptDigest } from "#src/eval/services/prompt-digest/prompt-digest.js";

const ClaudeRejudgeEvalCommandPropsSchema = z.object({
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where the labels path, judge model, Claude executable, repeats and threshold come from."),
});
export type ClaudeRejudgeEvalCommandProps = z.input<typeof ClaudeRejudgeEvalCommandPropsSchema>;

interface Rejudged {
  pair: LabelledPair;
  verdicts: boolean[];
  firstReason: string;
}

/**
 * The `rejudge` mode: runs the current judge model and prompt over every pair of the labelled file, `EVAL_REJUDGE_REPEATS`
 * times each, so the labelled set works as a regression fixture whenever `prompts/judge.md` or the judge model changes.
 * Agreement with the human labels is measured on each pair's first verdict. `claude -p` has no temperature control, so it
 * also reports the self-flip rate: the share of pairs whose repeats did not all get the same verdict. A judge failure or
 * usage limit throws its named error and writes no result. It exits 1 when raw agreement is below the threshold.
 */
export class ClaudeRejudgeEvalCommand implements EvalCommand {
  private readonly props: z.output<typeof ClaudeRejudgeEvalCommandPropsSchema>;

  constructor(props: ClaudeRejudgeEvalCommandProps) {
    this.props = ClaudeRejudgeEvalCommandPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    const input = this.props.environment.evalInput();
    const kitHome = resolve(input.KIT_HOME);
    const resultPath = resolve(input.EVAL_REJUDGE_PATH);
    const judge = new ClaudeCliJudge({ claudeBin: input.EVAL_CLAUDE_BIN, model: input.EVAL_JUDGE_MODEL, kitHome });
    const judgeIdentity = { judgeModel: input.EVAL_JUDGE_MODEL, judgePromptSha256: promptDigest.sha256(join(kitHome, "prompts", "judge.md")) };

    const rejudged: Rejudged[] = [];
    for (const pair of labelledPairs.load(resolve(input.EVAL_LABELS_PATH))) {
      const verdicts: boolean[] = [];
      let firstReason = "";
      for (let repeat = 0; repeat < input.EVAL_REJUDGE_REPEATS; repeat += 1) {
        const verdict = await judge.judgeFinding(
          { id: pair.issue.id, path: pair.issue.path, start_line: pair.issue.startLine, line: pair.issue.line, description: pair.issue.description },
          { path: pair.finding.path, start_line: pair.finding.startLine, line: pair.finding.line, subject: pair.finding.subject, discussion: pair.finding.discussion, details: pair.finding.details },
        );
        verdicts.push(verdict.same);
        if (repeat === 0) firstReason = verdict.reason;
      }
      rejudged.push({ pair, verdicts, firstReason });
    }

    const measure = judgeAgreement.measure(rejudged.map(({ pair, verdicts }) => ({ pairId: pair.pairId, humanSame: pair.humanSame, judgeSame: verdicts[0] ?? false })));
    const disagreements = rejudged.filter(({ pair, verdicts }) => pair.humanSame !== verdicts[0]).map((entry) => this.disagreement(entry));
    const flippedPairIds = rejudged.filter(({ verdicts }) => new Set(verdicts).size > 1).map(({ pair }) => pair.pairId);
    const selfFlipRate = flippedPairIds.length / rejudged.length;
    const threshold = input.EVAL_AGREEMENT_THRESHOLD;

    const { pairs, agreed, rawAgreement, kappa, confusion } = measure;
    const result = RejudgeResultWireSchema.parse({ ...judgeIdentity, pairs, repeats: input.EVAL_REJUDGE_REPEATS, agreed, rawAgreement, kappa, threshold, passed: rawAgreement >= threshold, confusion, disagreements, flippedPairIds, selfFlipRate });
    mkdirSync(dirname(resultPath), { recursive: true });
    writeFileSync(resultPath, `${JSON.stringify(result, null, 2)}\n`);

    const notes = [`Self-flip rate ${selfFlipRate.toFixed(3)}: ${flippedPairIds.length} of ${pairs} pairs got different verdicts across ${input.EVAL_REJUDGE_REPEATS} repeats`, `Judge cost ${judge.spentUsd().toFixed(4)} USD as reported`];
    process.stdout.write(agreementReport.render({ ...judgeIdentity, measure, threshold, disagreements, notes, resultPath }));
    return rawAgreement >= threshold ? 0 : 1;
  }

  private disagreement({ pair, firstReason }: Rejudged): Disagreement {
    return { pairId: pair.pairId, caseId: pair.caseId, humanSame: pair.humanSame, judgeSame: !pair.humanSame, humanNote: pair.humanNote, judgeReason: firstReason };
  }
}
