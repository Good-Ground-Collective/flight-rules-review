import { z } from "zod";

/**
 * One judge verdict as a line of `judgements.jsonl`: other tools read the file, so its keys are snake_case. A line holds
 * everything a human needs to re-judge the pair, and the judge model and prompt hash that produced the verdict.
 */
export const JudgementLineWireSchema = z
  .object({
    dataset: z.string(),
    caseId: z.string(),
    run: z.number().int().min(0),
    issueId: z.string(),
    issuePath: z.string(),
    issueStartLine: z.number().optional(),
    issueLine: z.number(),
    issueDescription: z.string(),
    findingPath: z.string(),
    findingStartLine: z.number().optional(),
    findingLine: z.number(),
    findingSubject: z.string(),
    findingDiscussion: z.string(),
    findingDetails: z.string(),
    same: z.boolean(),
    reason: z.string(),
    judgeModel: z.string(),
    judgePromptSha256: z.string(),
  })
  .transform((line) => ({
    dataset: line.dataset,
    case_id: line.caseId,
    run: line.run,
    issue_id: line.issueId,
    issue_path: line.issuePath,
    ...(line.issueStartLine === undefined ? {} : { issue_start_line: line.issueStartLine }),
    issue_line: line.issueLine,
    issue_description: line.issueDescription,
    finding_path: line.findingPath,
    ...(line.findingStartLine === undefined ? {} : { finding_start_line: line.findingStartLine }),
    finding_line: line.findingLine,
    finding_subject: line.findingSubject,
    finding_discussion: line.findingDiscussion,
    finding_details: line.findingDetails,
    same: line.same,
    reason: line.reason,
    judge_model: line.judgeModel,
    judge_prompt_sha256: line.judgePromptSha256,
  }));
