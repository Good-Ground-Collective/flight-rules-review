import { readFileSync } from "node:fs";
import { z, ZodError } from "zod";
import type { PlannedPass } from "#src/action-steps/schemas/pass-plan/pass-plan-schema.js";
import type { ReviewAttempt } from "#src/eval/models/review-attempt/review-attempt.js";
import type { ReviewerSession, ReviewerSessionRun } from "#src/eval/services/claude-session/claude-cli-session.js";
import type { ReviewSource, ReviewSourceRequest } from "#src/eval/services/review-sources/review-source.js";
import type { EnsembleResult } from "#src/review/result/models/ensemble-result/ensemble-result.js";
import { ensembleReview } from "#src/review/result/services/ensemble/ensemble-review.js";
import { reviewValidator } from "#src/review/result/services/validation/review-validator.js";

const ClaudeReviewSourcePropsSchema = z.object({
  session: z.custom<ReviewerSession>((value) => typeof value === "object" && value !== null).describe("Runs each review pass on a case."),
});
export type ClaudeReviewSourceProps = z.input<typeof ClaudeReviewSourcePropsSchema>;

/**
 * Claude reviewing a case through the passes the gather planned, one session after another, with the result read and checked the
 * way the action's post step does. A session that never finished, a usage limit, a lens that failed, an output that is not a
 * review and any strict-mode problem each make the run invalid; none of them is ever turned into an empty review. The cost and
 * duration of a valid run are summed over its passes.
 */
export class ClaudeReviewSource implements ReviewSource {
  readonly reviewer = "claude";

  private readonly props: z.output<typeof ClaudeReviewSourcePropsSchema>;

  constructor(props: ClaudeReviewSourceProps) {
    this.props = ClaudeReviewSourcePropsSchema.parse(props);
  }

  async obtain(request: ReviewSourceRequest): Promise<ReviewAttempt> {
    const { gathered } = request;
    const [primary, ...lenses] = gathered.passes;
    if (primary === undefined) return { valid: false, problems: ["the gather planned no review pass"] };

    const sessions = [await this.runPass(request, primary)];
    const primaryRead = this.readPasses([primary], sessions);
    const primarySucceeded = !sessions[0]?.timedOut && primaryRead.ok;
    if (primarySucceeded) for (const lens of lenses) sessions.push(await this.runPass(request, lens));

    const ran = gathered.passes.slice(0, sessions.length);
    const read = ran.length === 1 ? primaryRead : this.readPasses(ran, sessions);
    const timedOut = ran.filter((_, index) => sessions[index]?.timedOut);
    if (timedOut.length > 0) return this.timeout({ read, timedOut });
    if (!read.ok) return this.failure(read);

    try {
      const validated = reviewValidator.validate({
        output: read.output,
        openFindingIds: [],
        tierA: gathered.tierA,
        charters: gathered.charters,
        requireFileCoverage: gathered.requireFileCoverage,
        changedPaths: gathered.changedPaths,
      });
      if (validated.problems.length > 0) return { valid: false, problems: validated.problems, costUsd: read.totalCostUsd };

      return { valid: true, review: validated.review, costUsd: read.totalCostUsd, durationMs: read.durationMs };
    } catch (error) {
      if (!(error instanceof ZodError)) throw error;
      return { valid: false, problems: [`the review result was rejected: ${error.message}`], costUsd: read.totalCostUsd };
    }
  }

  /** One pass's session on the case. The action runs its lens steps only when the primary step succeeded, so `obtain` runs the lenses only after a primary that finished with a readable result. */
  private runPass(request: ReviewSourceRequest, pass: PlannedPass): Promise<ReviewerSessionRun> {
    const { plantedCase, built, gathered, run } = request;
    return this.props.session.run({
      caseId: plantedCase.eval.id,
      run,
      passId: pass.id,
      model: pass.model,
      maxTurns: pass.maxTurns,
      workspace: built.workspace,
      contextDir: gathered.contextDir,
      prompt: readFileSync(pass.promptFile, "utf8"),
      schema: gathered.schema,
    });
  }

  private readPasses(passes: readonly PlannedPass[], sessions: readonly ReviewerSessionRun[]): EnsembleResult {
    return ensembleReview.read({ transcripts: passes.map((pass, index) => ({ passId: pass.id, lens: pass.lens, file: sessions[index]?.executionFile ?? "" })) });
  }

  /** A session the wall-clock limit interrupted fails the run even when its transcript reads as a review, as the action's step would. */
  private timeout(request: { read: EnsembleResult; timedOut: PlannedPass[] }): ReviewAttempt {
    const { read, timedOut } = request;
    const problems = timedOut.map((pass) => `${pass.lens === undefined ? "the review session" : `${pass.id} (${pass.lens})`} outlived its wall-clock limit`);
    const failure = { valid: false as const, problems, costUsd: read.totalCostUsd };
    return !read.ok && read.usageLimit !== undefined ? { ...failure, usageLimit: read.usageLimit } : failure;
  }

  private failure(read: Extract<EnsembleResult, { ok: false }>): ReviewAttempt {
    const problems = read.problems.length > 0 ? read.problems : ["the review session stopped at a Claude usage limit"];
    const failure = { valid: false as const, problems, costUsd: read.totalCostUsd };
    return read.usageLimit === undefined ? failure : { ...failure, usageLimit: read.usageLimit };
  }
}
