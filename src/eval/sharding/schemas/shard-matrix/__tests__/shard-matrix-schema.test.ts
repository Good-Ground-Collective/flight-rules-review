import { describe, expect, it } from "vitest";
import { ShardMatrixWireSchema } from "#src/eval/sharding/schemas/shard-matrix/shard-matrix-schema.js";

describe("ShardMatrixWireSchema", () => {
  it("writes one matrix entry per shard with joined case ids and a blank cap when uncapped", () => {
    const matrix = ShardMatrixWireSchema.parse({
      maxParallel: 1,
      shards: [
        { index: 0, repeat: 0, caseIds: ["a", "b"], costCapUsd: 2.5 },
        { index: 1, repeat: 1, caseIds: ["c"] },
      ],
    });

    expect(matrix).toEqual({
      include: [
        { index: 0, repeat: 0, case_ids: "a,b", cost_cap_usd: "2.5" },
        { index: 1, repeat: 1, case_ids: "c", cost_cap_usd: "" },
      ],
    });
  });
});
