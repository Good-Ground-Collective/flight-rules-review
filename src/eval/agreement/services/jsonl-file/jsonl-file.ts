import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { z } from "zod";
import { JsonlFileMissingError, JsonlLineInvalidError } from "#src/eval/agreement/services/jsonl-file/jsonl-file-errors.js";

/** Reads and writes files of one JSON document per line. */
export interface JsonlFile {
  /**
   * Parses every non-blank line with the schema, in file order. Throws `JsonlFileMissingError` when the file is absent
   * and `JsonlLineInvalidError`, naming the line, for the first line the schema rejects.
   */
  read<Output>(path: string, schema: z.ZodType<Output, string>): Output[];

  /** Replaces the file with one line per row, creating its folder first. */
  write(path: string, rows: readonly unknown[]): void;
}

export class FsJsonlFile implements JsonlFile {
  read<Output>(path: string, schema: z.ZodType<Output, string>): Output[] {
    if (!existsSync(path)) throw new JsonlFileMissingError({ path });

    const lines = readFileSync(path, "utf8").split("\n");
    return lines.flatMap((line, index) => {
      if (line.trim() === "") return [];

      const parsed = schema.safeParse(line);
      if (!parsed.success) throw new JsonlLineInvalidError({ path, lineNumber: index + 1, detail: parsed.error.issues.map((issue) => issue.message).join("; ") });
      return [parsed.data];
    });
  }

  write(path: string, rows: readonly unknown[]): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, rows.map((row) => `${JSON.stringify(row)}\n`).join(""));
  }
}

export const jsonlFile: JsonlFile = new FsJsonlFile();
