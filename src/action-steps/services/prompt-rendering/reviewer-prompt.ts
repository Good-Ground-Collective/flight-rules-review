import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { ReviewLensSchema } from "#src/review/result/schemas/review-lens/review-lens-schema.js";

const ReviewerPromptRequestSchema = z.object({
  kitHome: z.string().describe("The directory holding `prompts/`."),
  prNumber: z.number(),
  repository: z.string().describe("The repository as owner/name."),
  contextDir: z.string().describe("The directory the reviewer reads."),
  trustedRef: z.string(),
  headSha: z.string(),
  requireFileCoverage: z.boolean().describe("Whether the reviewer must account for every changed file in `coverage.files`."),
  lens: ReviewLensSchema.optional().describe("Renders a lens pass, `prompts/lens.md` with that lens's addendum, instead of the primary pass's `prompts/reviewer.md`."),
});
export type ReviewerPromptRequest = z.input<typeof ReviewerPromptRequestSchema>;

/** Fills the reviewer's instructions for one pass. */
export interface ReviewerPrompt {
  render(request: ReviewerPromptRequest): string;
}

/** Where lens prompts are built from: the shared lens template, and each lens's focus addendum. */
export const lensPromptFiles = (kitHome: string): { template: string; focus: (lens: string) => string } => ({
  template: join(kitHome, "prompts", "lens.md"),
  focus: (lens) => join(kitHome, "prompts", "lenses", `${lens}.md`),
});

/** The reviewer or lens prompt template with its `{{PLACEHOLDER}}` markers replaced. */
export class TemplateReviewerPrompt implements ReviewerPrompt {
  private static readonly optionalFileCoverage =
    "**File coverage is optional here.** You may include `extensions.flight_rules.coverage.files` as `method.md` describes, but this action does not yet check it against the changed files. Where `method.md` says a changed file missing from `coverage.files` is reported as incomplete coverage, that does not apply in this action: leaving a file out does not make the pass INCOMPLETE.";
  private static readonly requiredFileCoverage =
    "**File coverage is required.** `extensions.flight_rules.coverage.files` must hold exactly one entry for every changed file in `pull-request.json`, as `method.md` describes: the new path for a renamed file, none for a deleted one. A changed file missing from `coverage.files`, or listed twice, makes the pass INCOMPLETE. Mark a file `reviewed` only after you read its diff.";

  render(request: ReviewerPromptRequest): string {
    const { kitHome, prNumber, repository, contextDir, trustedRef, headSha, requireFileCoverage, lens } = ReviewerPromptRequestSchema.parse(request);

    return this.template(kitHome, lens)
      .replaceAll("{{PR_NUMBER}}", String(prNumber))
      .replaceAll("{{REPOSITORY}}", repository)
      .replaceAll("{{CONTEXT_DIR}}", contextDir)
      .replaceAll("{{TRUSTED_REF}}", trustedRef)
      .replaceAll("{{HEAD_SHA}}", headSha)
      .replaceAll("{{FILE_COVERAGE}}", requireFileCoverage ? TemplateReviewerPrompt.requiredFileCoverage : TemplateReviewerPrompt.optionalFileCoverage);
  }

  private template(kitHome: string, lens: z.output<typeof ReviewLensSchema> | undefined): string {
    if (lens === undefined) return readFileSync(join(kitHome, "prompts", "reviewer.md"), "utf8");

    const files = lensPromptFiles(kitHome);
    const focus = readFileSync(files.focus(lens), "utf8").trim();
    return readFileSync(files.template, "utf8").replaceAll("{{LENS_NAME}}", lens).replaceAll("{{LENS_FOCUS}}", focus);
  }
}

export const reviewerPrompt: ReviewerPrompt = new TemplateReviewerPrompt();
