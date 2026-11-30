import { z } from "zod";
import { JsonLineSchema } from "#src/eval/agreement/schemas/json-line/json-line-schema.js";

/** One line of `judgements.jsonl` as the evaluation wrote it, restored to camelCase keys. */
export const JudgementRecordSchema = JsonLineSchema.pipe(
  z
    .object({
      dataset: z.string(),
      case_id: z.string(),
      run: z.number().int().min(0),
      issue_id: z.string(),
      issue_path: z.string(),
      issue_start_line: z.number().optional(),
      issue_line: z.number(),
      issue_description: z.string(),
      finding_path: z.string(),
      finding_start_line: z.number().optional(),
      finding_line: z.number(),
      finding_subject: z.string(),
      finding_discussion: z.string(),
      finding_details: z.string(),
      same: z.boolean(),
      reason: z.string(),
      judge_model: z.string(),
      judge_prompt_sha256: z.string(),
    })
    .transform((line) => ({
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
      judgePromptSha256: line.judge_prompt_sha256,
    })),
);
export type JudgementRecord = z.output<typeof JudgementRecordSchema>;
