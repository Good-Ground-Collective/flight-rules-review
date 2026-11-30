/** One job of a sharded evaluation: a chunk of the cases at one repeat. */
export interface EvalShard {
  /** The shard's position in the plan; it names the shard's artifact. */
  index: number;
  /** The zero-based repeat the shard reviews. */
  repeat: number;
  caseIds: string[];
  /** The share of the run's cost cap this shard may spend; absent when the run has no cap. */
  costCapUsd?: number;
}

/** How a sharded evaluation is split across jobs. */
export interface ShardPlan {
  shards: EvalShard[];
  /** How many shard jobs may run at once. */
  maxParallel: number;
}
