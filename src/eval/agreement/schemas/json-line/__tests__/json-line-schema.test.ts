import { describe, expect, it } from "vitest";
import { JsonLineSchema } from "#src/eval/agreement/schemas/json-line/json-line-schema.js";

describe("JsonLineSchema", () => {
  it("parses a JSON document", () => {
    expect(JsonLineSchema.parse('{"a":[1,2]}')).toEqual({ a: [1, 2] });
  });

  it("fails the schema, rather than throwing, on a line that is not JSON", () => {
    const parsed = JsonLineSchema.safeParse("{nope");

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("the line is not JSON");
  });
});
