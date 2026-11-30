import { describe, expect, it } from "vitest";
import { reviewFixtures } from "#src/review/__tests__/fixtures/review-fixtures.js";
import { findingPlacement } from "#src/review/publishing/services/placement/finding-placement.js";

describe("diff placement", () => {
  it("collects right-side lines per hunk, skipping deletions", () => {
    expect(findingPlacement.commentableLines("@@ -1,3 +1,2 @@\n a\n-b\n c\n@@ -10 +9,2 @@\n+x\n y").hunks).toEqual([[1, 2], [9, 10]]);
  });

  it("anchors inline inside a hunk, file-level outside it, body for unknown paths", () => {
    const files = findingPlacement.hunkIndex(reviewFixtures.snapshot().files);
    expect(findingPlacement.place({ path: "src/a.ts", line: 3 }, files)).toEqual({ kind: "inline", path: "src/a.ts", line: 3 });
    expect(findingPlacement.place({ path: "src/a.ts", line: 3, start_line: 2 }, files)).toMatchObject({ startLine: 2 });
    expect(findingPlacement.place({ path: "src/a.ts", line: 40 }, files)).toEqual({ kind: "file", path: "src/a.ts" });
    expect(findingPlacement.place({ path: "src/b.ts", line: 1 }, files)).toEqual({ kind: "body" });
    expect(findingPlacement.place({ path: "", line: 0 }, files)).toEqual({ kind: "body" });
  });

  it("puts findings on removed files in the body", () => {
    const files = findingPlacement.hunkIndex([{ filename: "gone.ts", status: "removed", additions: 0, deletions: 3, patch: reviewFixtures.PATCH }]);
    expect(findingPlacement.place({ path: "gone.ts", line: 1 }, files)).toEqual({ kind: "body" });
  });
});
