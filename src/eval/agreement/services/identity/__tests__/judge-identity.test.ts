import { describe, expect, it } from "vitest";
import { judgeIdentity } from "#src/eval/agreement/services/identity/judge-identity.js";
import { MixedJudgesError } from "#src/eval/agreement/services/identity/judge-identity-errors.js";

describe("RecordedJudgeIdentity", () => {
  it("returns the one judge behind every verdict", () => {
    const verdicts = [
      { judgeModel: "jm", judgePromptSha256: "abc" },
      { judgeModel: "jm", judgePromptSha256: "abc" },
    ];

    expect(judgeIdentity.sole(verdicts)).toEqual({ judgeModel: "jm", judgePromptSha256: "abc" });
  });

  it("returns an empty identity for no verdicts", () => {
    expect(judgeIdentity.sole([])).toEqual({ judgeModel: "", judgePromptSha256: "" });
  });

  it("throws MixedJudgesError naming each model and prompt when the model differs", () => {
    const verdicts = [
      { judgeModel: "jm-1", judgePromptSha256: "abc" },
      { judgeModel: "jm-2", judgePromptSha256: "abc" },
    ];

    expect(() => judgeIdentity.sole(verdicts)).toThrow(MixedJudgesError);
    expect(() => judgeIdentity.sole(verdicts)).toThrow("the verdicts come from 2 judges: jm-1 (prompt sha256 abc); jm-2 (prompt sha256 abc)");
  });

  it("throws MixedJudgesError when only the prompt differs", () => {
    const verdicts = [
      { judgeModel: "jm", judgePromptSha256: "abc" },
      { judgeModel: "jm", judgePromptSha256: "def" },
    ];

    expect(() => judgeIdentity.sole(verdicts)).toThrow(MixedJudgesError);
  });
});
