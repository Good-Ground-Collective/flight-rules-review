import { describe, expect, it } from "vitest";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { pairIdentity } from "#src/eval/agreement/services/pair-identity/pair-identity.js";

describe("Sha256PairIdentity", () => {
  it("gives the same id to the same pair judged in another repeat or with another verdict", () => {
    const first = agreementFixtures.record({ run: 0, same: true });
    const again = agreementFixtures.record({ run: 3, same: false, reason: "changed its mind" });

    expect(pairIdentity.idOf(first)).toBe(pairIdentity.idOf(again));
    expect(pairIdentity.idOf(first)).toMatch(/^p-[0-9a-f]{12}$/);
  });

  it.each([
    ["case", { caseId: "case-b" }],
    ["issue", { issueId: "other-issue" }],
    ["finding line", { findingLine: 99 }],
    ["finding subject", { findingSubject: "Another subject" }],
    ["finding path", { findingPath: "src/other.ts" }],
  ])("gives another id when the %s differs", (_name, overrides) => {
    expect(pairIdentity.idOf(agreementFixtures.record(overrides))).not.toBe(pairIdentity.idOf(agreementFixtures.record()));
  });
});
