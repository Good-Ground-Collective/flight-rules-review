import { describe, expect, it } from "vitest";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { ensembleReview } from "#src/review/result/services/ensemble/ensemble-review.js";
import { TranscriptFiles } from "#src/review/result/services/transcript/__tests__/fixtures/transcript-files.js";
import { LimitedTranscripts } from "#src/review/result/services/usage-limit/__tests__/fixtures/limited-transcripts.js";

describe("TranscriptEnsembleReview.read", () => {
  const files = new TranscriptFiles();
  const finished = (review: unknown, cost?: number, durationMs?: number): unknown[] => [
    { type: "result", subtype: "success", is_error: false, structured_output: review, total_cost_usd: cost, duration_ms: durationMs, num_turns: 3 },
  ];
  const primary = (review: unknown, cost?: number, durationMs?: number) => ({ passId: "primary", file: files.write(finished(review, cost, durationMs)) });
  const lens = (slot: number, name: "correctness" | "design" | "testing", review: unknown, cost?: number, durationMs?: number) => ({
    passId: `lens-${slot}`,
    lens: name,
    file: files.write(finished(review, cost, durationMs)),
  });

  it("returns a single pass exactly as the reviewer wrote it", () => {
    const review = reviewFixtures.review([reviewFixtures.newFinding()], "CHANGES_NEEDED");

    const result = ensembleReview.read({ transcripts: [primary(review, 1.5, 4000)] });

    expect(result).toEqual({ ok: true, output: review, lensCount: 0, trace: [], totalCostUsd: 1.5, durationMs: 4000 });
  });

  it("reports the reason a single pass has no review, without naming a pass", () => {
    const result = ensembleReview.read({ transcripts: [{ passId: "primary", file: "/nowhere/execution.json" }] });

    expect(result).toEqual({ ok: false, problems: ["the reviewer produced no execution transcript"], usageLimit: undefined, totalCostUsd: undefined });
  });

  it("merges two lenses, folding the duplicate finding and keeping the other lens's finding", () => {
    const duplicate = reviewFixtures.newFinding({ severity: "minor", blocking: false, line: 3, subject: "Validate the input before use" });
    const stronger = reviewFixtures.newFinding({ severity: "major", blocking: true, line: 3, subject: "Validate the input before use" });
    const other = reviewFixtures.newFinding({ severity: "minor", blocking: false, path: "src/b.ts", line: 9, subject: "Add a test for the empty case" });

    const result = ensembleReview.read({
      transcripts: [primary(reviewFixtures.review([duplicate], "APPROVED"), 1, 1000), lens(1, "correctness", reviewFixtures.review([stronger, other], "CHANGES_NEEDED"), 0.5, 500)],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const merged = result.output as { findings: { path: string; severity?: string; blocking: boolean }[]; outcome: string };
    expect(merged.findings.map((finding) => [finding.path, finding.severity, finding.blocking])).toEqual([
      ["src/a.ts", "major", true],
      ["src/b.ts", "minor", false],
    ]);
    expect(merged.outcome).toBe("CHANGES_NEEDED");
    expect(result.lensCount).toBe(1);
    expect(result.trace).toHaveLength(1);
    expect(result.trace[0]?.lens_indexes).toEqual([0, 1]);
    expect(result.totalCostUsd).toBe(1.5);
    expect(result.durationMs).toBe(1500);
  });

  it("leaves the cost and duration unknown when one pass of a merged review did not report them", () => {
    const review = reviewFixtures.review([], "APPROVED");

    const result = ensembleReview.read({ transcripts: [primary(review, 1, 1000), lens(1, "design", review)] });

    expect(result).toMatchObject({ ok: true, totalCostUsd: undefined, durationMs: undefined });
  });

  it("is incomplete, naming the lens, when a lens transcript is missing", () => {
    const review = reviewFixtures.review([], "APPROVED");

    const result = ensembleReview.read({ transcripts: [primary(review, 1), { passId: "lens-1", lens: "design", file: "/nowhere/lens-1.json" }] });

    expect(result).toEqual({ ok: false, problems: ["the design lens pass: the reviewer produced no execution transcript"], usageLimit: undefined, totalCostUsd: 1 });
  });

  it("is incomplete when a lens ended without a review", () => {
    const review = reviewFixtures.review([], "APPROVED");
    const failed = files.write([{ type: "result", subtype: "error_max_turns", is_error: true, total_cost_usd: 2 }]);

    const result = ensembleReview.read({ transcripts: [primary(review, 1), { passId: "lens-1", lens: "testing", file: failed }] });

    expect(result).toEqual({ ok: false, problems: ["the testing lens pass: the reviewer ended with error_max_turns"], usageLimit: undefined, totalCostUsd: 3 });
  });

  it("reports a failed primary pass alone, without a missing-lens problem, because the workflow skips the lenses then", () => {
    const failed = files.write([{ type: "result", subtype: "error_max_turns", is_error: true, total_cost_usd: 2 }]);

    const result = ensembleReview.read({
      transcripts: [{ passId: "primary", file: failed }, { passId: "lens-1", lens: "design", file: "/nowhere/lens-1.json" }],
    });

    expect(result).toEqual({ ok: false, problems: ["the reviewer ended with error_max_turns"], usageLimit: undefined, totalCostUsd: 2 });
  });

  it("reports a usage limit in a lens as the pass's usage limit and as a problem naming the lens", () => {
    const review = reviewFixtures.review([], "APPROVED");
    const limited = files.write(new LimitedTranscripts().withEvent());

    const result = ensembleReview.read({ transcripts: [primary(review), { passId: "lens-2", lens: "correctness", file: limited }] });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.usageLimit).toBeDefined();
    expect(result.problems).toEqual(["the correctness lens pass stopped at a Claude usage limit"]);
  });

  it("reports a usage limit in the primary pass as the usage limit alone, as a single pass does", () => {
    const review = reviewFixtures.review([], "APPROVED");
    const limited = files.write(new LimitedTranscripts().withEvent());

    const result = ensembleReview.read({ transcripts: [{ passId: "primary", file: limited }, lens(1, "design", review)] });

    expect(result).toMatchObject({ ok: false, problems: [] });
    expect(result.ok ? undefined : result.usageLimit).toBeDefined();
  });

  it("is incomplete, naming the lens, when a lens's output is not a review", () => {
    const review = reviewFixtures.review([], "APPROVED");

    const result = ensembleReview.read({ transcripts: [primary(review), lens(1, "design", { summary: "not a review" })] });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatch(/^the design lens pass: the review result was rejected: /);
  });

  it("is incomplete when the lenses reviewed different heads", () => {
    const review = reviewFixtures.review([], "APPROVED");
    const elsewhere = { ...reviewFixtures.review([], "APPROVED"), head_sha: "c".repeat(40) };

    const result = ensembleReview.read({ transcripts: [primary(review, 1), lens(1, "testing", elsewhere, 1)] });

    expect(result).toEqual({ ok: false, problems: ["the lens reviews could not be merged: lenses reviewed different heads"], totalCostUsd: 2 });
  });
});
