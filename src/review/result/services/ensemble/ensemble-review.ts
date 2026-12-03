import { InvalidReviewError, ReviewEnsemble, reviewContract } from "@good-ground-collective/flight-rules/review";
import type { Review } from "@good-ground-collective/flight-rules/review";
import { z, ZodError } from "zod";
import type { EnsembleResult } from "#src/review/result/models/ensemble-result/ensemble-result.js";
import type { ExecutionResult } from "#src/review/result/models/execution-result/execution-result.js";
import type { UsageLimit } from "#src/review/result/models/usage-limit/usage-limit.js";
import { ReviewLensSchema } from "#src/review/result/schemas/review-lens/review-lens-schema.js";
import { transcriptReader } from "#src/review/result/services/transcript/transcript-reader.js";

const EnsembleReadRequestSchema = z.object({
  transcripts: z
    .array(
      z.object({
        passId: z.string().min(1).describe("The pass the transcript belongs to: `primary`, or `lens-<slot>`."),
        lens: ReviewLensSchema.optional().describe("The lens the pass reviewed through; absent for the primary pass."),
        file: z.string().describe("The pass's execution transcript; it may not exist."),
      }),
    )
    .min(1)
    .describe("Every pass of the review, primary first."),
});
export type EnsembleReadRequest = z.input<typeof EnsembleReadRequestSchema>;

/** Turns the transcripts of a review's passes into the one candidate review the evidence checks start from. */
export interface EnsembleReview {
  /**
   * A review with a single pass is returned as that pass wrote it. A failed primary pass is reported alone, as a single pass would be:
   * the workflow skips the lens passes then, so their missing transcripts say nothing more. With lens passes, the result is not ok, and says why in
   * `problems`, when any pass has no usable transcript, when a pass stopped at a usage limit, when a pass's output is not a
   * review, or when the merge rejects the lenses; the pass is then INCOMPLETE. Otherwise the reviews are merged with the
   * primary pass leading, and the output is the merged review.
   */
  read(request: EnsembleReadRequest): EnsembleResult;
}

interface PassRead {
  passId: string;
  lens: z.output<typeof ReviewLensSchema> | undefined;
  result: ExecutionResult;
}

/** Reads each pass with the transcript reader and merges lens reviews with the flight-rules ensemble merge. */
export class TranscriptEnsembleReview implements EnsembleReview {
  read(request: EnsembleReadRequest): EnsembleResult {
    const { transcripts } = EnsembleReadRequestSchema.parse(request);
    const reads: PassRead[] = transcripts.map((transcript) => ({ passId: transcript.passId, lens: transcript.lens, result: transcriptReader.read(transcript.file) }));
    const totalCostUsd = this.cost(reads);

    const [lead] = reads;
    if (lead !== undefined && !lead.result.ok) return { ok: false, problems: this.failureProblems([lead]), usageLimit: this.usageLimit([lead]), totalCostUsd };

    const failures = reads.filter((read) => !read.result.ok);
    if (failures.length > 0) return { ok: false, problems: this.failureProblems(reads), usageLimit: this.usageLimit(failures), totalCostUsd };

    const [first] = reads;
    if (reads.length === 1 && first?.result.ok)
      return { ok: true, output: first.result.output, lensCount: 0, trace: [], totalCostUsd, durationMs: first.result.durationMs };

    return this.merged(reads);
  }

  private merged(reads: PassRead[]): EnsembleResult {
    const totalCostUsd = this.cost(reads);
    const parsed: Review[] = [];
    const problems: string[] = [];
    for (const read of reads) {
      if (!read.result.ok) continue;
      try {
        parsed.push(reviewContract.parse(read.result.output));
      } catch (error) {
        if (!(error instanceof ZodError) && !(error instanceof InvalidReviewError)) throw error;
        problems.push(`${this.label(read)}: the review result was rejected: ${error.message}`);
      }
    }
    if (problems.length > 0) return { ok: false, problems, totalCostUsd };

    try {
      const { review, trace } = ReviewEnsemble.merge({ lenses: parsed, primary: 0 });
      return { ok: true, output: review, lensCount: reads.length - 1, trace, totalCostUsd, durationMs: this.duration(reads) };
    } catch (error) {
      if (!(error instanceof InvalidReviewError)) throw error;
      return { ok: false, problems: [`the lens reviews could not be merged: ${error.message}`], totalCostUsd };
    }
  }

  private failureProblems(reads: PassRead[]): string[] {
    const single = reads.length === 1;
    return reads.flatMap((read) => {
      const { result } = read;
      if (result.ok) return [];
      if (single) return result.usageLimit === undefined ? [result.reason] : [];
      if (result.usageLimit !== undefined) return read.lens === undefined ? [] : [`${this.label(read)} stopped at a Claude usage limit`];

      return [`${this.label(read)}: ${result.reason}`];
    });
  }

  private usageLimit(failures: PassRead[]): UsageLimit | undefined {
    return failures.map((read) => (read.result.ok ? undefined : read.result.usageLimit)).find((limit) => limit !== undefined);
  }

  private label(read: PassRead): string {
    return read.lens === undefined ? "the primary pass" : `the ${read.lens} lens pass`;
  }

  private cost(reads: PassRead[]): number | undefined {
    const reported = reads.flatMap((read) => (read.result.totalCostUsd === undefined ? [] : [read.result.totalCostUsd]));
    const allOk = reads.every((read) => read.result.ok);
    if (reported.length === 0 || (allOk && reported.length < reads.length)) return undefined;

    return reported.reduce((sum, value) => sum + value, 0);
  }

  private duration(reads: PassRead[]): number | undefined {
    const durations = reads.flatMap((read) => (read.result.ok && read.result.durationMs !== undefined ? [read.result.durationMs] : []));
    return durations.length === reads.length ? durations.reduce((sum, value) => sum + value, 0) : undefined;
  }
}

export const ensembleReview: EnsembleReview = new TranscriptEnsembleReview();
