import { z } from "zod";
import type { LabelPair } from "#src/eval/agreement/schemas/label-pair/label-pair-schema.js";

const SideBySidePairViewPropsSchema = z.object({ columnWidth: z.number().int().min(20).default(60).describe("The width of each of the two columns, in characters.") });
export type SideBySidePairViewProps = z.input<typeof SideBySidePairViewPropsSchema>;

/** Lays a pair out for a human to compare. */
export interface PairView {
  /** The issue on the left and the finding on the right, under a heading that counts the pair among those to label. */
  render(pair: LabelPair, position: { index: number; total: number }): string;
}

export class SideBySidePairView implements PairView {
  private readonly props: z.output<typeof SideBySidePairViewPropsSchema>;

  constructor(props: SideBySidePairViewProps = {}) {
    this.props = SideBySidePairViewPropsSchema.parse(props);
  }

  render(pair: LabelPair, position: { index: number; total: number }): string {
    const width = this.props.columnWidth;
    const issue = [`PLANTED ISSUE ${pair.issue.path}:${this.lines(pair.issue.startLine, pair.issue.line)}`, "", pair.issue.description];
    const finding = [`REVIEW FINDING ${pair.finding.path}:${this.lines(pair.finding.startLine, pair.finding.line)}`, "", pair.finding.subject, "", pair.finding.discussion, "", pair.finding.details];

    const left = this.wrap(issue, width);
    const right = this.wrap(finding, width);
    const rows = Math.max(left.length, right.length);
    const body = Array.from({ length: rows }, (_row, index) => `${(left[index] ?? "").padEnd(width)} | ${right[index] ?? ""}`.trimEnd());

    return [`Pair ${position.index} of ${position.total} (${pair.pairId}, case ${pair.caseId})`, "-".repeat(width * 2 + 3), ...body, "-".repeat(width * 2 + 3), ""].join("\n");
  }

  private lines(startLine: number | undefined, line: number): string {
    return startLine === undefined || startLine === line ? String(line) : `${startLine}-${line}`;
  }

  private wrap(paragraphs: readonly string[], width: number): string[] {
    return paragraphs.flatMap((paragraph) => {
      const wrapped: string[] = [];
      let current = "";
      for (const word of paragraph.split(/\s+/).filter((candidate) => candidate !== "")) {
        const chunks = word.length > width ? (word.match(new RegExp(`.{1,${width}}`, "g")) ?? []) : [word];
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
}
