import { describe, expect, it } from "vitest";
import { reviewGate } from "#src/review/result/services/gate/review-gate.js";

describe("OutcomeReviewGate", () => {
  it("fails anything but APPROVED by default", () => {
    expect(reviewGate.exitCode("APPROVED", "not-approved")).toBe(0);
    for (const outcome of ["CHANGES_NEEDED", "ESCALATE", "INCOMPLETE"] as const) expect(reviewGate.exitCode(outcome, "not-approved")).toBe(1);
    expect(reviewGate.exitCode("CHANGES_NEEDED", "incomplete")).toBe(0);
    expect(reviewGate.exitCode("INCOMPLETE", "incomplete")).toBe(1);
    expect(reviewGate.exitCode("INCOMPLETE", "never")).toBe(0);
  });
});
