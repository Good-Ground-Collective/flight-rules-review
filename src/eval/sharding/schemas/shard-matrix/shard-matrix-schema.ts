import { z } from "zod";
import type { ShardPlan } from "#src/eval/sharding/models/shard-plan/shard-plan.js";

/** The shard list as a GitHub Actions matrix: `fromJSON` reads it, so its keys are snake_case and every value is a string or number a job can hand to its environment. */
export const ShardMatrixWireSchema = z
  .custom<ShardPlan>((value) => typeof value === "object" && value !== null)
  .transform((plan) => ({
    include: plan.shards.map((shard) => ({
      index: shard.index,
      repeat: shard.repeat,
      case_ids: shard.caseIds.join(","),
      cost_cap_usd: shard.costCapUsd === undefined ? "" : String(shard.costCapUsd),
    })),
  }));
