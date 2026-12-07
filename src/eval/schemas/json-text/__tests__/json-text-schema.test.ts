import { describe, expect, it } from "vitest";
import { JsonTextSchema } from "#src/eval/schemas/json-text/json-text-schema.js";

describe("JsonTextSchema", () => {
  it("parses JSON text", () => {
    expect(JsonTextSchema.parse('{"a":1}')).toEqual({ a: 1 });
  });

  it("fails the schema, rather than throwing, on text that is not JSON", () => {
    const parsed = JsonTextSchema.safeParse("{");

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("the text is not valid JSON");
  });
});
