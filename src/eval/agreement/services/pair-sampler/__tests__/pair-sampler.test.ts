import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { agreementFixtures } from "#src/eval/agreement/__tests__/fixtures/agreement-fixtures.js";
import { SeededPairSampler } from "#src/eval/agreement/services/pair-sampler/pair-sampler.js";
import { HardPairsCrowdOutCasesError, NotEnoughHardPairsError, NotEnoughPairsError, SampleTooSmallError } from "#src/eval/agreement/services/pair-sampler/pair-sampler-errors.js";

describe("SeededPairSampler", () => {
  const sampler = (overrides: { seed?: number; size?: number; minHardPairs?: number } = {}) => new SeededPairSampler({ seed: 1, size: 40, minHardPairs: 8, lineWindow: 3, ...overrides });

  const corpus = (cases: number, shape: { sameEach?: number; hardEach?: number; easyEach?: number } = {}) => agreementFixtures.corpus(cases, shape);

  it("draws the requested number of distinct pairs, half judged same and half judged different", () => {
    const sample = sampler().sample(corpus(30));

    expect(sample).toHaveLength(40);
    expect(new Set(sample.map((pair) => pair.pairId)).size).toBe(40);
    expect(sample.filter((pair) => pair.record.same)).toHaveLength(20);
    expect(sample.filter((pair) => !pair.record.same)).toHaveLength(20);
  });

  it("represents every case", () => {
    const sample = sampler().sample(corpus(30));

    expect(new Set(sample.map((pair) => pair.record.caseId)).size).toBe(30);
  });

  it("includes at least the required number of hard pairs: same path, within the line window, judged different", () => {
    const sample = sampler({ minHardPairs: 12 }).sample(corpus(30));

    const hard = sample.filter((pair) => pair.hard);
    expect(hard.length).toBeGreaterThanOrEqual(12);
    expect(hard.every((pair) => !pair.record.same && pair.record.findingPath === pair.record.issuePath)).toBe(true);
  });

  it("does not call a pair hard when it is outside the window, in another file, file-level or judged same", () => {
    const records = [
      agreementFixtures.record({ caseId: "a", findingLine: 104, issueLine: 100, same: false, findingSubject: "outside" }),
      agreementFixtures.record({ caseId: "b", findingLine: 100, issueLine: 100, same: false, findingPath: "src/z.ts", findingSubject: "elsewhere" }),
      agreementFixtures.record({ caseId: "c", findingLine: 0, issueLine: 100, same: false, findingSubject: "file level" }),
      agreementFixtures.record({ caseId: "d", findingLine: 100, issueLine: 100, same: true, findingSubject: "agreed" }),
      agreementFixtures.record({ caseId: "e", findingLine: 103, issueLine: 100, same: false, findingSubject: "at the edge" }),
    ];

    const sample = sampler({ size: 5, minHardPairs: 1 }).sample(records);

    expect(sample.filter((pair) => pair.hard).map((pair) => pair.record.caseId)).toEqual(["e"]);
  });

  it("measures the window from the ends of the issue and finding ranges", () => {
    const spanning = agreementFixtures.record({ issueStartLine: 90, issueLine: 100, findingStartLine: 104, findingLine: 110, same: false });

    const [pair] = sampler({ size: 2, minHardPairs: 0 }).sample([spanning, agreementFixtures.record({ caseId: "case-b", findingSubject: "other" })]);

    expect(pair?.hard).toBe(false);
  });

  it("draws the same sample for the same seed and another for a different seed", () => {
    const records = corpus(30);

    const ids = (seed: number) => sampler({ seed }).sample(records).map((pair) => pair.pairId);

    expect(ids(5)).toEqual(ids(5));
    expect(ids(5)).not.toEqual(ids(6));
  });

  it("counts a pair judged in several repeats once, by its first judgement", () => {
    const first = agreementFixtures.record({ run: 0, same: true });
    const second = agreementFixtures.record({ run: 1, same: false });

    const sample = sampler({ size: 2, minHardPairs: 0 }).sample([second, first, agreementFixtures.record({ caseId: "case-b", findingSubject: "other" })]);

    expect(sample).toHaveLength(2);
    expect(sample.find((pair) => pair.record.caseId === "case-a")?.record.same).toBe(true);
  });

  it("fills from the other verdict when too few pairs were judged one way", () => {
    const sample = sampler({ minHardPairs: 0 }).sample(corpus(30, { sameEach: 0, hardEach: 1, easyEach: 1 }));

    expect(sample).toHaveLength(40);
    expect(sample.every((pair) => !pair.record.same)).toBe(true);
  });

  it("orders the sample by case then pair id", () => {
    const sample = sampler().sample(corpus(30));

    const keys = sample.map((pair) => `${pair.record.caseId}/${pair.pairId}`);
    expect(keys).toEqual([...keys].sort());
  });

  it("refuses a sample larger than the distinct pairs available", () => {
    expect(() => sampler({ size: 200 }).sample(corpus(30))).toThrow(NotEnoughPairsError);
  });

  it("refuses when the judgements hold too few hard pairs", () => {
    expect(() => sampler().sample(corpus(30, { hardEach: 0 }))).toThrow(NotEnoughHardPairsError);
  });

  it("refuses a sample too small to represent every case", () => {
    expect(() => sampler({ size: 20 }).sample(corpus(30))).toThrow(SampleTooSmallError);
  });

  it("refuses hard pairs concentrated in one case that leave no room for the other cases", () => {
    const hardInOneCase = Array.from({ length: 10 }, (_, index) => agreementFixtures.record({ caseId: "case-hard", issueLine: 100, findingLine: 101, same: false, findingSubject: `hard ${index}` }));
    const records = [...hardInOneCase, ...corpus(35, { hardEach: 0 })];

    expect(() => sampler().sample(records)).toThrow(HardPairsCrowdOutCasesError);
  });

  it("never returns more pairs than the size when the hard pairs are spread over enough cases", () => {
    const sample = sampler({ size: 36, minHardPairs: 8 }).sample(corpus(36, { hardEach: 1 }));

    expect(sample).toHaveLength(36);
  });

  it("refuses hard pairs that cannot fit in the half of the sample judged different", () => {
    expect(() => sampler({ size: 10, minHardPairs: 8 })).toThrow(ZodError);
  });
});
