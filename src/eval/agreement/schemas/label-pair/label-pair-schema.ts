import { z } from "zod";
import { JsonLineSchema } from "#src/eval/agreement/schemas/json-line/json-line-schema.js";

/** One pair for a human to label, with the issue and the finding side by side. It carries no judge verdict. */
export const LabelPairObjectSchema = z.object({
  pairId: z.string(),
  dataset: z.string(),
  caseId: z.string(),
  issue: z.object({
    id: z.string(),
    path: z.string(),
    startLine: z.number().optional(),
    line: z.number(),
    description: z.string(),
  }),
  finding: z.object({
    path: z.string(),
    startLine: z.number().optional(),
    line: z.number(),
    subject: z.string(),
    discussion: z.string(),
    details: z.string(),
  }),
  humanSame: z.boolean().nullable().describe("`null` until the human answers."),
  humanNote: z.string(),
});
export type LabelPair = z.output<typeof LabelPairObjectSchema>;

/** A pair as a line of the labels file: `{ pair_id, dataset, case_id, issue, finding, human_same, human_note }`. */
export const LabelPairWireSchema = LabelPairObjectSchema.transform((pair) => ({
  pair_id: pair.pairId,
  dataset: pair.dataset,
  case_id: pair.caseId,
  issue: {
    id: pair.issue.id,
    path: pair.issue.path,
    ...(pair.issue.startLine === undefined ? {} : { start_line: pair.issue.startLine }),
    line: pair.issue.line,
    description: pair.issue.description,
  },
  finding: {
    path: pair.finding.path,
    ...(pair.finding.startLine === undefined ? {} : { start_line: pair.finding.startLine }),
    line: pair.finding.line,
    subject: pair.finding.subject,
    discussion: pair.finding.discussion,
    details: pair.finding.details,
  },
  human_same: pair.humanSame,
  human_note: pair.humanNote,
}));

/** A line of the labels file, restored to camelCase keys. */
export const LabelPairSchema = JsonLineSchema.pipe(
  z
    .object({
      pair_id: z.string(),
      dataset: z.string(),
      case_id: z.string(),
      issue: z.object({
        id: z.string(),
        path: z.string(),
        start_line: z.number().optional(),
        line: z.number(),
        description: z.string(),
      }),
      finding: z.object({
        path: z.string(),
        start_line: z.number().optional(),
        line: z.number(),
        subject: z.string(),
        discussion: z.string(),
        details: z.string(),
      }),
      human_same: z.boolean().nullable(),
      human_note: z.string(),
    })
    .transform(
      (line): LabelPair => ({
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
          details: line.finding.details,
        },
        humanSame: line.human_same,
        humanNote: line.human_note,
      }),
    ),
);
