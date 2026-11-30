/** What gathering a recorded head and base produced: where the reviewer reads, and what it is told. */
export interface HistoricGather {
  headSha: string;
  baseSha: string;
  mergeBase: string;
  trustedRef: string;
  contextDir: string;
  prompt: string;
  schema: Record<string, unknown>;
  charters: string[];
  tierA: string[];
  changedLines: number;
  /** Set when the change is too large to review; the context directory is then empty and no reviewer should run. */
  incompleteReason: string;
}
