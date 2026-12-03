import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PosterHarness } from "#src/action-steps/__tests__/fixtures/poster-harness.js";
import { gatherStates } from "#src/action-steps/__tests__/fixtures/gather-state-builder.js";
import { JsonGatherStateFile } from "#src/action-steps/services/gather-state/gather-state-file.js";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { LimitedTranscripts } from "#src/review/result/services/usage-limit/__tests__/fixtures/limited-transcripts.js";

describe("posting a review with lens passes", () => {
  const harness = new PosterHarness();
  let api: PosterHarness["api"];
  let outDir: string;
  let errors: string[];
  let logs: string[];

  const poster = (env: Record<string, string> = {}) => harness.poster(env);
  const serveReviewApi = () => harness.serveReviewApi();
  const writeTranscript = (pass: string, transcript: unknown[]) => harness.writeTranscript(pass, transcript);
  const finished = (review: Parameters<PosterHarness["finished"]>[0]) => harness.finished(review);

  beforeEach(() => {
    harness.setUp();
    ({ api, outDir, errors, logs } = harness);
  });

  afterEach(() => harness.tearDown());

  const lensPass = (slot: number, lens: "correctness" | "design" | "testing") => ({ id: `lens-${slot}`, role: "lens" as const, lens, promptFile: `/out/prompts/lens-${slot}.md`, model: "claude-opus-5-5", maxTurns: 100 });
  const primaryPass = gatherStates.state().passes;
  const duplicate = reviewFixtures.newFinding({ severity: "minor", blocking: false, line: 3, subject: "Validate the input before use" });
  const stronger = reviewFixtures.newFinding({ severity: "major", blocking: true, line: 3, subject: "Validate the input before use" });
  const other = reviewFixtures.newFinding({ severity: "minor", blocking: false, line: 9, subject: "Add a test for the empty case" });

  const prepare = (lenses: ReturnType<typeof lensPass>[]): void => {
    new JsonGatherStateFile({ directory: outDir }).write(gatherStates.state({ passes: [...primaryPass, ...lenses], changesSinceReview: null }));
    serveReviewApi();
  };

  const summaryBody = (): string => {
    const body = api.writes.map((write) => write.body as { body?: string }).find((body) => body.body?.includes("flight-rules review"));
    return body?.body ?? "";
  };

  it("merges the lens reviews with the primary review before planning, folding a duplicate finding", async () => {
    prepare([lensPass(1, "correctness"), lensPass(2, "testing")]);
    writeTranscript("primary", finished(reviewFixtures.review([duplicate], "APPROVED")));
    writeTranscript("lens-1", finished(reviewFixtures.review([stronger], "CHANGES_NEEDED")));
    writeTranscript("lens-2", finished(reviewFixtures.review([other], "APPROVED")));

    const stepSummary = join(outDir, "step-summary.md");

    const code = await poster({ DRY_RUN: "true", GITHUB_STEP_SUMMARY: stepSummary }).run();

    const logged = logs.join("\n");
    const summary = readFileSync(stepSummary, "utf8");
    expect(code).toBe(1);
    expect(logs).toContain("Outcome: CHANGES_NEEDED");
    expect(logged).toContain("2 new findings");
    expect(logged).toContain("Validate the input before use");
    expect(logged).toContain("Add a test for the empty case");
    expect(summary).toContain("1 blocking · 1 optional · 2 lens passes");
    expect(summary).toContain("<summary>Lens passes: 2 · 1 merged finding</summary>");
  });

  it("ends INCOMPLETE and names the lens when a lens transcript is missing", async () => {
    prepare([lensPass(1, "design")]);
    writeTranscript("primary", finished(reviewFixtures.review([], "APPROVED")));

    const code = await poster().run();

    expect(code).toBe(1);
    expect(logs).toContain("Outcome: INCOMPLETE");
    expect(logs).toContain("::warning::the design lens pass: the reviewer produced no execution transcript");
    expect(JSON.stringify(api.writes)).not.toContain("APPROVE");
  });

  it("reports a primary usage limit once, with no missing-lens problem, when the workflow skipped the lenses", async () => {
    prepare([lensPass(1, "design"), lensPass(2, "testing")]);
    writeTranscript("primary", new LimitedTranscripts().withEvent());

    const code = await poster().run();

    expect(code).toBe(1);
    expect(logs).toContain("Outcome: INCOMPLETE");
    expect(logs.filter((line) => line.startsWith("::warning::")).length).toBe(1);
    expect(logs.some((line) => line.includes("lens pass"))).toBe(false);
    expect(summaryBody()).toContain("Claude usage limit reached");
  });

  it("reports a failed primary pass without a missing-lens problem", async () => {
    prepare([lensPass(1, "design")]);

    await poster().run();

    expect(logs).toContain("::warning::the reviewer produced no execution transcript");
    expect(logs.some((line) => line.includes("lens pass"))).toBe(false);
  });

  it("ends INCOMPLETE with the usage-limit notice when a lens stopped at the limit", async () => {
    prepare([lensPass(1, "testing")]);
    writeTranscript("primary", finished(reviewFixtures.review([], "APPROVED")));
    writeTranscript("lens-1", new LimitedTranscripts().withEvent());

    const code = await poster().run();

    expect(code).toBe(1);
    expect(logs).toContain("Outcome: INCOMPLETE");
    expect(logs).toContain("::warning::the testing lens pass stopped at a Claude usage limit");
    expect(summaryBody()).toContain("Claude usage limit reached");
  });

  it("ends INCOMPLETE when the lenses reviewed different heads, instead of failing the step", async () => {
    prepare([lensPass(1, "correctness")]);
    writeTranscript("primary", finished(reviewFixtures.review([], "APPROVED")));
    writeTranscript("lens-1", finished({ ...reviewFixtures.review([], "APPROVED"), head_sha: "c".repeat(40) }));

    const code = await poster().run();

    expect(code).toBe(1);
    expect(errors).toEqual([]);
    expect(logs).toContain("::warning::the lens reviews could not be merged: lenses reviewed different heads");
    expect(logs).toContain("Outcome: INCOMPLETE");
  });

  it("applies the strict checks to the merged review, not to the lenses alone", async () => {
    prepare([lensPass(1, "design")]);
    const bare = reviewFixtures.review([], "APPROVED");
    writeTranscript("primary", finished(bare));
    writeTranscript("lens-1", finished({ ...bare, extensions: undefined }));

    const code = await poster().run();

    expect(code).toBe(0);
    expect(logs).toContain("Outcome: APPROVED");
  });
});
