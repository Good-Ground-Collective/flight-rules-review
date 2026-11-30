import type { PlantedCase } from "#src/eval/schemas/planted-case/planted-case-schema.js";

/** A planted case materialised as a checkout the reviewer can be pointed at. */
export interface BuiltCase {
  /** The worktree, detached at `headSha`. */
  workspace: string;
  baseSha: string;
  headSha: string;
  pull: PlantedCase["pull"];
}
