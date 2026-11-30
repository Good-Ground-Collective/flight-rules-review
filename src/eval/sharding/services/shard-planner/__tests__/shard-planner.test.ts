import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { ChunkedShardPlanner } from "#src/eval/sharding/services/shard-planner/shard-planner.js";
import { CostCapTooSmallError, ShardLimitExceededError } from "#src/eval/sharding/services/shard-planner/shard-planner-errors.js";

describe("ChunkedShardPlanner", () => {
  const planner = new ChunkedShardPlanner();
  const ids = (count: number) => Array.from({ length: count }, (_, index) => `case-${index}`);

  it("plans one shard per repeat when a repeat fits in a shard", () => {
    const plan = planner.plan({ caseIds: ids(3), repeats: 2, shardMaxRuns: 10, maxParallel: 1 });

    expect(plan.maxParallel).toBe(1);
    expect(plan.shards).toEqual([
      { index: 0, repeat: 0, caseIds: ["case-0", "case-1", "case-2"] },
      { index: 1, repeat: 1, caseIds: ["case-0", "case-1", "case-2"] },
    ]);
  });

  it("splits a repeat into the fewest even chunks that fit", () => {
    const plan = planner.plan({ caseIds: ids(7), repeats: 2, shardMaxRuns: 3, maxParallel: 2 });

    expect(plan.shards.map((shard) => [shard.index, shard.repeat, shard.caseIds.length])).toEqual([
      [0, 0, 3],
      [1, 0, 2],
      [2, 0, 2],
      [3, 1, 3],
      [4, 1, 2],
      [5, 1, 2],
    ]);
    expect(plan.shards.slice(0, 3).flatMap((shard) => shard.caseIds)).toEqual(ids(7));
  });

  it("divides the cost cap evenly across the shards, rounding down to a cent", () => {
    const plan = planner.plan({ caseIds: ids(2), repeats: 3, shardMaxRuns: 10, maxParallel: 1, costCapUsd: 10 });

    expect(plan.shards.map((shard) => shard.costCapUsd)).toEqual([3.33, 3.33, 3.33]);
  });

  it("refuses a cost cap that leaves a shard less than a cent", () => {
    expect(() => planner.plan({ caseIds: ids(2), repeats: 3, shardMaxRuns: 10, maxParallel: 1, costCapUsd: 0.02 })).toThrow(CostCapTooSmallError);
  });

  it("refuses a plan wider than a matrix", () => {
    expect(() => planner.plan({ caseIds: ids(30), repeats: 10, shardMaxRuns: 1, maxParallel: 1 })).toThrow(ShardLimitExceededError);
    expect(planner.plan({ caseIds: ids(25), repeats: 10, shardMaxRuns: 1, maxParallel: 1 }).shards).toHaveLength(250);
  });

  it("refuses a plan with no cases", () => {
    expect(() => planner.plan({ caseIds: [], repeats: 1, shardMaxRuns: 1, maxParallel: 1 })).toThrow(ZodError);
  });
});
