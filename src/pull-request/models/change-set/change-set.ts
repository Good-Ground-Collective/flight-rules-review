import type { PullFile } from "#src/pull-request/models/wire/pull-request-wire.js";

/** Everything that changed between two commits, in the shape GitHub lists a pull request's files. */
export interface ChangeSet {
  files: PullFile[];
  changedLines: number;
}
