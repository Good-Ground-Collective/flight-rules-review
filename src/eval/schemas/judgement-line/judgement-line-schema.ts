import { z } from "zod";

/** One judge verdict as a line of `judgements.jsonl`: other tools read the file, so its keys are snake_case. */
export const JudgementLineWireSchema = z
  .object({
    issueId: z.string(),
    issuePath: z.string(),
    issueLine: z.number(),
    findingPath: z.string(),
    findingLine: z.number(),
    findingSubject: z.string(),
    same: z.boolean(),
    reason: z.string(),
  })
  .transform((line) => ({
    issue_id: line.issueId,
    issue_path: line.issuePath,
    issue_line: line.issueLine,
    finding_path: line.findingPath,
    finding_line: line.findingLine,
    finding_subject: line.findingSubject,
    same: line.same,
    reason: line.reason,
  }));
