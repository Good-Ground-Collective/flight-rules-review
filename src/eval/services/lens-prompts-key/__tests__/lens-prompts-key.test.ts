import { describe, expect, it } from "vitest";
import { lensPromptsKey } from "#src/eval/services/lens-prompts-key/lens-prompts-key.js";

describe("SortedLensPromptsKey", () => {
  it("names the template and each lens, sorted by lens name", () => {
    expect(lensPromptsKey.key({ lensTemplateSha256: "t", lensPromptSha256: { testing: "c", design: "b" } })).toBe("template (sha256 t), design (sha256 b), testing (sha256 c)");
  });

  it("gives the same key whatever the order of the lenses", () => {
    expect(lensPromptsKey.key({ lensTemplateSha256: "t", lensPromptSha256: { design: "b", testing: "c" } })).toBe(
      lensPromptsKey.key({ lensTemplateSha256: "t", lensPromptSha256: { testing: "c", design: "b" } }),
    );
  });

  it("says not used when nothing was recorded", () => {
    expect(lensPromptsKey.key({})).toBe("not used");
  });
});
