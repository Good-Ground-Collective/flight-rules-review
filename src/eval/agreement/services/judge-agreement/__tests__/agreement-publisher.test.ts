import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RatedPair } from "#src/eval/agreement/models/rated-pair/rated-pair.js";
import { AgreementResultWireSchema } from "#src/eval/agreement/schemas/agreement-result/agreement-result-schema.js";
import { RejudgeResultWireSchema } from "#src/eval/agreement/schemas/rejudge-result/rejudge-result-schema.js";
import { agreementPublisher } from "#src/eval/agreement/services/judge-agreement/agreement-publisher.js";
import { NoRatedPairsError } from "#src/eval/agreement/services/judge-agreement/judge-agreement-errors.js";

describe("FileAgreementPublisher", () => {
  let root: string;
  let stdout: string[];

  const publication = (overrides: { ratings?: readonly RatedPair[]; threshold?: number } = {}) => ({
    judgeModel: "jm",
    judgePromptSha256: "abc",
    ratings: [
      { pairId: "p-1", humanSame: true, judgeSame: true },
      { pairId: "p-2", humanSame: false, judgeSame: true },
    ],
    disagreements: [{ pairId: "p-2", caseId: "case-a", humanSame: false, judgeSame: true, humanNote: "" }],
    threshold: 0.5,
    resultPath: join(root, "nested", "result.json"),
    resultSchema: AgreementResultWireSchema,
    ...overrides,
  });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "agreement-publisher-"));
    stdout = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("writes the measured result, prints the report and exits 0 when raw agreement reaches the threshold", () => {
    const exitCode = agreementPublisher.publish(publication());

    expect(exitCode).toBe(0);
    expect(JSON.parse(readFileSync(join(root, "nested", "result.json"), "utf8"))).toMatchObject({ judge_model: "jm", pairs: 2, agreed: 1, raw_agreement: 0.5, passed: true });
    expect(stdout.join("")).toContain("Raw agreement 1/2 = 0.500 (threshold 0.50): PASS");
  });

  it("exits 1 below the threshold", () => {
    expect(agreementPublisher.publish(publication({ threshold: 0.9 }))).toBe(1);
  });

  it("writes the extra fields through the result schema and prints the notes", () => {
    agreementPublisher.publish({ ...publication(), resultSchema: RejudgeResultWireSchema, extraFields: { repeats: 3, flippedPairIds: ["p-2"], selfFlipRate: 0.5 }, notes: ["Self-flip rate 0.500"] });

    expect(JSON.parse(readFileSync(join(root, "nested", "result.json"), "utf8"))).toMatchObject({ repeats: 3, flipped_pair_ids: ["p-2"], self_flip_rate: 0.5 });
    expect(stdout.join("")).toContain("Self-flip rate 0.500");
  });

  it("lets the measured figures win over an extra field that claims the run passed", () => {
    const extraFields = { repeats: 3, flippedPairIds: ["p-2"], selfFlipRate: 0.5, passed: true };

    const exitCode = agreementPublisher.publish({ ...publication({ threshold: 0.9 }), resultSchema: RejudgeResultWireSchema, extraFields });

    expect(exitCode).toBe(1);
    expect(JSON.parse(readFileSync(join(root, "nested", "result.json"), "utf8"))).toMatchObject({ passed: false, raw_agreement: 0.5 });
  });

  it("throws NoRatedPairsError and writes nothing for no ratings", () => {
    expect(() => agreementPublisher.publish(publication({ ratings: [] }))).toThrow(NoRatedPairsError);
    expect(existsSync(join(root, "nested", "result.json"))).toBe(false);
    expect(stdout).toEqual([]);
  });
});
