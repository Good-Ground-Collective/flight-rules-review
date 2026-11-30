import { z } from "zod";
import type { EvalShard, ShardPlan } from "#src/eval/sharding/models/shard-plan/shard-plan.js";
import { CostCapTooSmallError, ShardLimitExceededError } from "#src/eval/sharding/services/shard-planner/shard-planner-errors.js";

const ShardPlanRequestSchema = z.object({
  caseIds: z.array(z.string().min(1)).min(1).describe("The cases to review, in the order they are chunked."),
  repeats: z.number().int().positive().describe("How many times each case is reviewed."),
  shardMaxRuns: z.number().int().positive().describe("The most case reviews one shard performs."),
  maxParallel: z.number().int().positive().describe("How many shard jobs may run at once."),
  costCapUsd: z.number().positive().optional().describe("The cost cap of the whole run, split evenly across the shards."),
});
export type ShardPlanRequest = z.input<typeof ShardPlanRequestSchema>;

/** Splits an evaluation into the jobs a workflow matrix runs. */
export interface ShardPlanner {
  /**
   * One shard per repeat; a repeat with more cases than `shardMaxRuns` is split into the fewest chunks that fit, as even
   * as possible. A cost cap is divided equally, so the shards together stay near it. Throws `ShardLimitExceededError`
   * past 256 shards and `CostCapTooSmallError` when a share would be under a cent.
   */
  plan(request: ShardPlanRequest): ShardPlan;
}

export class ChunkedShardPlanner implements ShardPlanner {
  private static readonly matrixLimit = 256;

  plan(request: ShardPlanRequest): ShardPlan {
    const { caseIds, repeats, shardMaxRuns, maxParallel, costCapUsd } = ShardPlanRequestSchema.parse(request);
    const chunks = this.chunks(caseIds, shardMaxRuns);
    const shardCount = chunks.length * repeats;
    if (shardCount > ChunkedShardPlanner.matrixLimit) throw new ShardLimitExceededError({ shardCount, limit: ChunkedShardPlanner.matrixLimit });

    const share = costCapUsd === undefined ? undefined : Math.floor((costCapUsd / shardCount) * 100) / 100;
    if (costCapUsd !== undefined && share === 0) throw new CostCapTooSmallError({ costCapUsd, shardCount });

    const shards: EvalShard[] = Array.from({ length: shardCount }, (_, index) => ({
      index,
      repeat: Math.floor(index / chunks.length),
      caseIds: chunks[index % chunks.length] ?? [],
      ...(share === undefined ? {} : { costCapUsd: share }),
    }));
    return { shards, maxParallel };
  }

  private chunks(caseIds: readonly string[], shardMaxRuns: number): string[][] {
    const chunkCount = Math.ceil(caseIds.length / shardMaxRuns);
    const base = Math.floor(caseIds.length / chunkCount);
    const larger = caseIds.length % chunkCount;

    let start = 0;
    return Array.from({ length: chunkCount }, (_, chunk) => {
      const end = start + base + (chunk < larger ? 1 : 0);
      const ids = caseIds.slice(start, end);
      start = end;
      return ids;
    });
  }
}

export const shardPlanner: ShardPlanner = new ChunkedShardPlanner();
