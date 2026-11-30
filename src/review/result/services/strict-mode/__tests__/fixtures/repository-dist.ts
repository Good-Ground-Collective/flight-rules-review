import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

export class RepositoryDist {
  readonly path = join(this.findRepositoryRoot(import.meta.dirname), "dist");

  private findRepositoryRoot(from: string): string {
    return existsSync(join(from, "package.json")) ? from : this.findRepositoryRoot(dirname(from));
  }
}
