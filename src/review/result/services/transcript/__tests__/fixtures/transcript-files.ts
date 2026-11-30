import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export class TranscriptFiles {
  write(value: unknown): string {
    const path = join(tmpdir(), `exec-${Math.random()}.json`);
    writeFileSync(path, JSON.stringify(value));
    return path;
  }
}
