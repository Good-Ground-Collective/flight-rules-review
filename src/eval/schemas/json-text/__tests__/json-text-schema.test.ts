import { describe, expect, it } from "vitest";
import { jsonTextSchema } from "#src/eval/schemas/json-text/json-text-schema.js";

describe("jsonTextSchema", () => {
  it("parses JSON text", () => {
    expect(jsonTextSchema("baseline file").parse('{"a":1}')).toEqual({ a: 1 });
  });

  it("fails the schema, rather than throwing, on text that is not JSON, and names the kind of file", () => {
    const parsed = jsonTextSchema("baseline file").safeParse("{");

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("the baseline file is not valid JSON");
  });
});
