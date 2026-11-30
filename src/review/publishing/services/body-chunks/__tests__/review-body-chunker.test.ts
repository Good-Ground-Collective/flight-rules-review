import { describe, expect, it } from "vitest";
import { reviewBodyChunker } from "#src/review/publishing/services/body-chunks/review-body-chunker.js";

describe("chunkBodies", () => {
  it("splits long bodies", () => {
    expect(reviewBodyChunker.chunkBodies("h", ["a".repeat(40_000), "b".repeat(40_000)])).toHaveLength(2);
    expect(reviewBodyChunker.chunkBodies("h", [])).toEqual([]);
  });
});
