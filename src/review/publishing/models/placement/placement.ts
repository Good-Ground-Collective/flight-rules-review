/** Right-side line numbers GitHub accepts for an inline comment, one ordered list of lines per hunk. */
export interface FileHunks {
  hunks: number[][];
}

export type Placement =
  | { kind: "inline"; path: string; line: number; startLine?: number }
  | { kind: "file"; path: string }
  | { kind: "body" };

export type InlinePlacement = Extract<Placement, { kind: "inline" }>;
