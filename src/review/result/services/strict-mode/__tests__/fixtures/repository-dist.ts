import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { RepositoryRootNotFoundError } from "#src/review/result/services/strict-mode/__tests__/fixtures/repository-root-errors.js";

export class RepositoryDist {
  readonly path = join(this.findRepositoryRoot(import.meta.dirname), "dist");

  private findRepositoryRoot(startDirectory: string): string {
    for (let directory = startDirectory; ; directory = dirname(directory)) {
      if (existsSync(join(directory, "package.json"))) return directory;
      if (dirname(directory) === directory) throw new RepositoryRootNotFoundError({ startDirectory });
    }
  }
}
