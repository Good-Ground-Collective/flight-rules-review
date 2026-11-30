import { z } from "zod";

const ShardLimitExceededErrorPropsSchema = z.object({ shardCount: z.number(), limit: z.number() });
export type ShardLimitExceededErrorProps = z.input<typeof ShardLimitExceededErrorPropsSchema>;

/** The plan needs more jobs than one matrix can hold. */
export class ShardLimitExceededError extends Error {
  constructor(props: ShardLimitExceededErrorProps) {
    const { shardCount, limit } = ShardLimitExceededErrorPropsSchema.parse(props);
    super(`the plan needs ${shardCount} shards but a matrix holds at most ${limit}; lower the repeats or raise the shard size`);
    this.name = "ShardLimitExceededError";
  }
}

const NoCasesToPlanErrorPropsSchema = z.object({ directory: z.string() });
export type NoCasesToPlanErrorProps = z.input<typeof NoCasesToPlanErrorPropsSchema>;

/** There is nothing to review, so there is nothing to shard. */
export class NoCasesToPlanError extends Error {
  constructor(props: NoCasesToPlanErrorProps) {
    const { directory } = NoCasesToPlanErrorPropsSchema.parse(props);
    super(`no cases found under ${directory}`);
    this.name = "NoCasesToPlanError";
  }
}

const CostCapTooSmallErrorPropsSchema = z.object({ costCapUsd: z.number(), shardCount: z.number() });
export type CostCapTooSmallErrorProps = z.input<typeof CostCapTooSmallErrorPropsSchema>;

/** Splitting the cost cap across the shards leaves each less than a cent. */
export class CostCapTooSmallError extends Error {
  constructor(props: CostCapTooSmallErrorProps) {
    const { costCapUsd, shardCount } = CostCapTooSmallErrorPropsSchema.parse(props);
    super(`a cost cap of ${costCapUsd} USD leaves less than a cent for each of ${shardCount} shards`);
    this.name = "CostCapTooSmallError";
  }
}
