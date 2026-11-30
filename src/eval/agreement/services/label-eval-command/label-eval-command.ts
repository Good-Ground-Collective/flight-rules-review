import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { z } from "zod";
import type { EvalEnvironment } from "#src/config/services/eval-environment/eval-environment.js";
import { LabelAnswerSchema } from "#src/eval/agreement/schemas/label-answer/label-answer-schema.js";
import { LabelPairSchema, LabelPairWireSchema, type LabelPair } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { SideBySidePairView } from "#src/eval/agreement/services/pair-view/pair-view.js";
import type { EvalCommand } from "#src/eval/services/eval-command/eval-command.js";

const StdinLabelEvalCommandPropsSchema = z.object({
  environment: z.custom<EvalEnvironment>((value) => typeof value === "object" && value !== null).describe("Where the labels path comes from."),
});
export type StdinLabelEvalCommandProps = z.input<typeof StdinLabelEvalCommandPropsSchema>;

/**
 * The `label` mode: shows each unlabelled pair with the issue and the finding side by side, reads one answer per line from
 * standard input (`y`, `n` or `skip`, optionally followed by a note) and saves the labels file after every answer, so
 * stopping loses nothing. It never reads the judge's verdicts. A skipped pair stays unlabelled and comes back next time;
 * an answer it cannot read asks again. Input that ends before the last pair leaves the rest unlabelled.
 */
export class StdinLabelEvalCommand implements EvalCommand {
  private readonly props: z.output<typeof StdinLabelEvalCommandPropsSchema>;
  private readonly view = new SideBySidePairView();

  constructor(props: StdinLabelEvalCommandProps) {
    this.props = StdinLabelEvalCommandPropsSchema.parse(props);
  }

  async run(): Promise<number> {
    const path = resolve(this.props.environment.evalInput().EVAL_LABELS_PATH);
    const pairs = jsonlFile.read(path, LabelPairSchema);
    const pending = pairs.filter((pair) => pair.humanSame === null);

    const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
    let labelled = 0;
    for (const [index, pair] of pending.entries()) {
      process.stdout.write(this.view.render(pair, { index: index + 1, total: pending.length }));

      const answer = await this.ask(lines);
      if (answer === undefined) break;
      if (answer.same === null) continue;

      const position = pairs.findIndex((candidate) => candidate.pairId === pair.pairId);
      pairs[position] = { ...pair, humanSame: answer.same, humanNote: answer.note };
      jsonlFile.write(path, pairs.map((saved: LabelPair) => LabelPairWireSchema.parse(saved)));
      labelled += 1;
    }

    process.stdout.write(`Labelled ${labelled} pairs this session; ${pairs.filter((pair) => pair.humanSame === null).length} still unlabelled in ${path}\n`);
    return 0;
  }

  private async ask(lines: AsyncIterator<string>): Promise<z.output<typeof LabelAnswerSchema> | undefined> {
    for (;;) {
      process.stdout.write("Same defect? [y/n/skip, optional note] > ");
      const next = await lines.next();
      if (next.done === true) return undefined;

      const answer = LabelAnswerSchema.safeParse(next.value);
      if (answer.success) return answer.data;
      process.stdout.write("Answer y, n or skip.\n");
    }
  }
}
