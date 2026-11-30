import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { JsonLineSchema } from "#src/eval/agreement/schemas/json-line/json-line-schema.js";
import { jsonlFile } from "#src/eval/agreement/services/jsonl-file/jsonl-file.js";
import { JsonlFileMissingError, JsonlLineInvalidError } from "#src/eval/agreement/services/jsonl-file/jsonl-file-errors.js";

describe("FsJsonlFile", () => {
  const root = mkdtempSync(join(tmpdir(), "jsonl-file-"));
  const rowSchema = JsonLineSchema.pipe(z.object({ id: z.number() }));

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("writes one line per row, creating the folder, and reads them back in order", () => {
    const path = join(root, "nested", "rows.jsonl");

    jsonlFile.write(path, [{ id: 1 }, { id: 2 }]);

    expect(readFileSync(path, "utf8")).toBe('{"id":1}\n{"id":2}\n');
    expect(jsonlFile.read(path, rowSchema)).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it("skips blank lines", () => {
    const path = join(root, "blank.jsonl");
    writeFileSync(path, '{"id":1}\n\n   \n{"id":2}\n');

    expect(jsonlFile.read(path, rowSchema)).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it("names the line of a row that fails the schema", () => {
    const path = join(root, "bad-row.jsonl");
    writeFileSync(path, '{"id":1}\n{"id":"two"}\n');

    expect(() => jsonlFile.read(path, rowSchema)).toThrow(new JsonlLineInvalidError({ path, lineNumber: 2, detail: "Invalid input: expected number, received string" }));
  });

  it("names the line of a row that is not JSON", () => {
    const path = join(root, "bad-json.jsonl");
    writeFileSync(path, "not json\n");

    expect(() => jsonlFile.read(path, rowSchema)).toThrow(new JsonlLineInvalidError({ path, lineNumber: 1, detail: "the line is not JSON" }));
  });

  it("raises a named error for a file that does not exist", () => {
    expect(() => jsonlFile.read(join(root, "absent.jsonl"), rowSchema)).toThrow(JsonlFileMissingError);
  });
});
