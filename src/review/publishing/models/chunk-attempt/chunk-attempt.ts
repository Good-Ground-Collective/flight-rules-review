/** How far posting the review chunks got: `failed` is the index of the first chunk that did not land, -1 when all did. */
export interface ChunkAttempt {
  failed: number;
  error?: unknown;
  unknown?: boolean;
}
