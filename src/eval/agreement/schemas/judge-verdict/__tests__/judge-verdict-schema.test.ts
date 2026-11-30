import { describe, expect, it } from "vitest";
import { PairVerdictSchema, PairVerdictWireSchema } from "#src/eval/agreement/schemas/judge-verdict/judge-verdict-schema.js";

describe("pair verdict schemas", () => {
  const verdict = { pairId: "p-1", judgeSame: false, judgeReason: "different defects", judgeModel: "jm", judgePromptSha256: "abc" };

  it("writes the sidecar line with snake_case keys", () => {
    expect(PairVerdictWireSchema.parse(verdict)).toEqual({ pair_id: "p-1", judge_same: false, judge_reason: "different defects", judge_model: "jm", judge_prompt_sha256: "abc" });
  });

  it("reads back the verdict it wrote", () => {
    expect(PairVerdictSchema.parse(JSON.stringify(PairVerdictWireSchema.parse(verdict)))).toEqual(verdict);
  });
});
