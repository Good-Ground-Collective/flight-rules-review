import { OptionalNitpicks, UnifiedDiffChanges } from "@good-ground-collective/flight-rules/review";
import { describe, expect, it } from "vitest";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { lateFindings } from "#src/review/result/services/late-findings/late-findings.js";

describe("GateLateFindings.split", () => {
  const changes = new UnifiedDiffChanges({ entries: new Map([["src/a.ts", new Set([40])]]) });
  const bundles = new OptionalNitpicks();

  it("defers a finding below the threshold on lines the PR already had", () => {
    const minor = reviewFixtures.newFinding({ severity: "minor", blocking: false, line: 3 });
    const review = reviewFixtures.review([minor], "APPROVED");

    const split = lateFindings.split({ review, changes, threshold: "major" });

    expect(split.deferred).toEqual([minor]);
    expect(split.review.findings).toEqual([]);
    expect(split.review.outcome).toBe("APPROVED");
  });

  it("posts a finding at the threshold or above it, and one on changed lines", () => {
    const major = reviewFixtures.newFinding({ severity: "major", line: 3 });
    const critical = reviewFixtures.newFinding({ severity: "critical", line: 4 });
    const changedMinor = reviewFixtures.newFinding({ severity: "minor", blocking: false, line: 40 });
    const review = reviewFixtures.review([major, critical, changedMinor], "CHANGES_NEEDED");

    const split = lateFindings.split({ review, changes, threshold: "major" });

    expect(split.deferred).toEqual([]);
    expect(split.review).toBe(review);
  });

  it("posts every finding when there is no diff, and a PR-wide finding even with one", () => {
    const minor = reviewFixtures.newFinding({ severity: "minor", blocking: false, line: 3 });
    const prWide = reviewFixtures.newFinding({ severity: "minor", blocking: false, line: 0, subject: "Whole pull request" });

    const withoutDiff = lateFindings.split({ review: reviewFixtures.review([minor], "APPROVED"), changes: undefined, threshold: "critical" });
    const withDiff = lateFindings.split({ review: reviewFixtures.review([prWide], "APPROVED"), changes, threshold: "critical" });

    expect(withoutDiff.deferred).toEqual([]);
    expect(withoutDiff.review.findings).toEqual([minor]);
    expect(withDiff.deferred).toEqual([]);
    expect(withDiff.review.findings).toEqual([prWide]);
  });

  it.each(["CHANGES_NEEDED", "ESCALATE"] as const)("turns a claimed %s into APPROVED when deferral removed every blocker", (claimed) => {
    const blocker = reviewFixtures.newFinding({ severity: "major", blocking: true, line: 3 });
    const review = reviewFixtures.review([blocker], claimed);

    const split = lateFindings.split({ review, changes, threshold: "critical" });

    expect(split.deferred).toEqual([blocker]);
    expect(split.review.outcome).toBe("APPROVED");
  });

  it("keeps the claim when a blocker survives or deferral removed no blocker", () => {
    const deferredBlocker = reviewFixtures.newFinding({ severity: "major", blocking: true, line: 3 });
    const surviving = reviewFixtures.newFinding({ severity: "critical", blocking: true, line: 4 });
    const deferredNit = reviewFixtures.newFinding({ severity: "trivial", blocking: false, line: 5 });

    const survives = lateFindings.split({ review: reviewFixtures.review([deferredBlocker, surviving], "CHANGES_NEEDED"), changes, threshold: "critical" });
    const noBlockerDeferred = lateFindings.split({ review: reviewFixtures.review([deferredNit], "CHANGES_NEEDED"), changes, threshold: "critical" });

    expect(survives.review.outcome).toBe("CHANGES_NEEDED");
    expect(survives.review.findings).toEqual([surviving]);
    expect(noBlockerDeferred.review.outcome).toBe("CHANGES_NEEDED");
  });

  it("downgrades a claimed ESCALATE to CHANGES_NEEDED when its only blocking decide was deferred and another blocker survives", () => {
    const decide = reviewFixtures.decisionFinding({ line: 3 });
    const surviving = reviewFixtures.newFinding({ severity: "critical", blocking: true, line: 4 });

    const split = lateFindings.split({ review: reviewFixtures.review([decide, surviving], "ESCALATE"), changes, threshold: "critical" });

    expect(split.deferred).toEqual([decide]);
    expect(split.review.findings).toEqual([surviving]);
    expect(split.review.outcome).toBe("CHANGES_NEEDED");
  });

  it("keeps a claimed ESCALATE when a blocking decide survives", () => {
    const deferredBlocker = reviewFixtures.newFinding({ severity: "major", blocking: true, line: 3 });
    const survivingDecide = { ...reviewFixtures.decisionFinding({ line: 4 }), severity: "critical" as const };

    const split = lateFindings.split({ review: reviewFixtures.review([deferredBlocker, survivingDecide], "ESCALATE"), changes, threshold: "critical" });

    expect(split.deferred).toEqual([deferredBlocker]);
    expect(split.review.outcome).toBe("ESCALATE");
  });

  it("merges deferred findings by fingerprint and reports a change only when the bundle differs", () => {
    const finding = reviewFixtures.newFinding({ severity: "minor", blocking: false, line: 3 });
    const empty = reviewFixtures.followUpBundle();

    const first = lateFindings.merge(empty, [finding]);
    const again = lateFindings.merge(first.bundle, [finding]);

    expect(first.changed).toBe(true);
    expect(first.bundle).toEqual(reviewFixtures.followUpBundle(bundles.entry(finding)));
    expect(first.fingerprints).toEqual([bundles.fingerprint(finding)]);
    expect(again.changed).toBe(false);
    expect(again.bundle).toEqual(first.bundle);
  });
});
