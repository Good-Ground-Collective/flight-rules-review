import { z, ZodError } from "zod";
import type { ReviewAttempt } from "#src/eval/models/review-attempt/review-attempt.js";
import type { ReviewerSession } from "#src/eval/services/claude-session/claude-cli-session.js";
import type { ReviewSource, ReviewSourceRequest } from "#src/eval/services/review-sources/review-source.js";
import { transcriptReader } from "#src/review/result/services/transcript/transcript-reader.js";
import { reviewValidator } from "#src/review/result/services/validation/review-validator.js";

const ClaudeReviewSourcePropsSchema = z.object({
  session: z.custom<ReviewerSession>((value) => typeof value === "object" && value !== null).describe("Runs the reviewer on a case."),
});
export type ClaudeReviewSourceProps = z.input<typeof ClaudeReviewSourcePropsSchema>;

/**
 * Claude reviewing a case, with the result checked the way the action's post step checks it. A session that never finished, a
 * usage limit, an output that is not a review and any strict-mode problem each make the run invalid; none of them is
 * ever turned into an empty review.
 */
export class ClaudeReviewSource implements ReviewSource {
  readonly reviewer = "claude";

  private readonly props: z.output<typeof ClaudeReviewSourcePropsSchema>;

  constructor(props: ClaudeReviewSourceProps) {
    this.props = ClaudeReviewSourcePropsSchema.parse(props);
  }

  async obtain(request: ReviewSourceRequest): Promise<ReviewAttempt> {
    const { plantedCase, built, gathered, run } = request;
    const session = await this.props.session.run({
      caseId: plantedCase.eval.id,
      run,
      workspace: built.workspace,
      contextDir: gathered.contextDir,
      prompt: gathered.prompt,
      schema: gathered.schema,
    });

    const execution = transcriptReader.read(session.executionFile);
    if (!execution.ok) {
      const reason = session.timedOut ? "the review session outlived its wall-clock limit" : execution.reason;
      const failure = { valid: false as const, problems: [reason], costUsd: execution.totalCostUsd };
      return execution.usageLimit === undefined ? failure : { ...failure, usageLimit: execution.usageLimit };
    }

    try {
      const validated = reviewValidator.validate({
        output: execution.output,
        openFindingIds: [],
        tierA: gathered.tierA,
        charters: gathered.charters,
        requireFileCoverage: gathered.requireFileCoverage,
        changedPaths: gathered.changedPaths,
      });
      if (validated.problems.length > 0) return { valid: false, problems: validated.problems, costUsd: execution.totalCostUsd };

      return { valid: true, review: validated.review, costUsd: execution.totalCostUsd, durationMs: execution.durationMs };
    } catch (error) {
      if (!(error instanceof ZodError)) throw error;
      return { valid: false, problems: [`the review result was rejected: ${error.message}`], costUsd: execution.totalCostUsd };
    }
  }
}
