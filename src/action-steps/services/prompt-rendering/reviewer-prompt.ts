import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const ReviewerPromptRequestSchema = z.object({
  kitHome: z.string().describe("The directory holding `prompts/reviewer.md`."),
  prNumber: z.number(),
  repository: z.string().describe("The repository as owner/name."),
  contextDir: z.string().describe("The directory the reviewer reads."),
  trustedRef: z.string(),
  headSha: z.string(),
});
export type ReviewerPromptRequest = z.input<typeof ReviewerPromptRequestSchema>;

/** Fills the reviewer's instructions for one pass. */
export interface ReviewerPrompt {
  render(request: ReviewerPromptRequest): string;
}

/** The reviewer prompt template with its `{{PLACEHOLDER}}` markers replaced. */
export class TemplateReviewerPrompt implements ReviewerPrompt {
  render(request: ReviewerPromptRequest): string {
    const { kitHome, prNumber, repository, contextDir, trustedRef, headSha } = ReviewerPromptRequestSchema.parse(request);
    return readFileSync(join(kitHome, "prompts", "reviewer.md"), "utf8")
      .replaceAll("{{PR_NUMBER}}", String(prNumber))
      .replaceAll("{{REPOSITORY}}", repository)
      .replaceAll("{{CONTEXT_DIR}}", contextDir)
      .replaceAll("{{TRUSTED_REF}}", trustedRef)
      .replaceAll("{{HEAD_SHA}}", headSha);
  }
}

export const reviewerPrompt: ReviewerPrompt = new TemplateReviewerPrompt();
