import { describe, expect, it } from "vitest";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { SideBySidePairView } from "#src/eval/agreement/services/pair-view/pair-view.js";

describe("SideBySidePairView", () => {
  const view = new SideBySidePairView({ columnWidth: 30 });
  const position = { index: 3, total: 40 };

  it("puts the issue on the left and the finding on the right, row by row", () => {
    const text = view.render(agreementFixtures.pair(), position);

    const rows = text.split("\n");
    expect(rows[0]).toBe("Pair 3 of 40 (p-000000000001, case case-a)");
    const headingRow = rows.find((row) => row.includes("PLANTED ISSUE"));
    expect(headingRow?.indexOf("PLANTED ISSUE")).toBe(0);
    expect(headingRow?.indexOf("|")).toBe(31);
    expect(headingRow).toContain("| REVIEW FINDING src/a.ts:10");
  });

  it("wraps long text inside its column and splits a word longer than the column", () => {
    const pair = agreementFixtures.pair({ issue: { id: "i", path: "src/a.ts", startLine: 4, line: 6, description: `${"word ".repeat(20)}${"x".repeat(70)}` } });

    const rows = view.render(pair, position).split("\n");

    expect(rows.find((row) => row.includes("PLANTED ISSUE"))).toContain("src/a.ts:4-6");
    expect(rows.filter((row) => row.includes(" | ")).every((row) => (row.split(" | ")[0] ?? "").length <= 30)).toBe(true);
    expect(rows.filter((row) => row.startsWith("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"))).toHaveLength(2);
  });

  it("shows the finding's subject, discussion and details", () => {
    const text = view.render(agreementFixtures.pair(), position);

    expect(text).toContain("Validate the input before");
    expect(text).toContain("Unvalidated input reaches");
    expect(text).toContain("Parse the input.");
  });
});
