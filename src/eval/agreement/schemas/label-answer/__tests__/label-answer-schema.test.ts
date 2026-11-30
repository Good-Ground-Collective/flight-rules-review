import { describe, expect, it } from "vitest";
import { LabelAnswerSchema } from "#src/eval/agreement/schemas/label-answer/label-answer-schema.js";

describe("LabelAnswerSchema", () => {
  it.each([
    ["y", true],
    ["Y", true],
    ["n", false],
    ["N", false],
    ["skip", null],
    ["s", null],
    ["  SKIP  ", null],
  ])("reads %j as %s", (text, same) => {
    expect(LabelAnswerSchema.parse(text)).toEqual({ same, note: "" });
  });

  it("keeps the words after the answer as the note", () => {
    expect(LabelAnswerSchema.parse("n  only renames the helper")).toEqual({ same: false, note: "only renames the helper" });
  });

  it.each(["", "maybe", "yes", "ny"])("rejects %j", (text) => {
    expect(LabelAnswerSchema.safeParse(text).success).toBe(false);
  });
});
