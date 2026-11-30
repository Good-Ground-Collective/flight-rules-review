import { z } from "zod";
import type { SampledPair } from "#src/eval/agreement/models/sampled-pair/sampled-pair.js";
import type { JudgementRecord } from "#src/eval/agreement/schemas/judgement-record/judgement-record-schema.js";
import { pairIdentity } from "#src/eval/agreement/services/pair-identity/pair-identity.js";
import { HardPairsCrowdOutCasesError, NotEnoughHardPairsError, NotEnoughPairsError, SampleTooSmallError } from "#src/eval/agreement/services/pair-sampler/pair-sampler-errors.js";
import { Mulberry32SeededRandom } from "#src/eval/agreement/services/seeded-random/seeded-random.js";

const SeededPairSamplerPropsSchema = z
  .object({
    seed: z.number().int().min(0),
    size: z.number().int().min(2).describe("How many pairs to draw."),
    minHardPairs: z.number().int().min(0).describe("The fewest hard pairs the sample includes."),
    lineWindow: z.number().int().min(0).describe("How many lines apart an issue and a finding may be and still make a pair hard."),
  })
  .refine((props) => props.minHardPairs <= Math.ceil(props.size / 2), { message: "the hard pairs are judged different, so they must fit in half the sample" });
export type SeededPairSamplerProps = z.input<typeof SeededPairSamplerPropsSchema>;

/** Draws the pairs a human labels to check the judge. */
export interface PairSampler {
  /**
   * A seeded sample of distinct pairs: half judged same and half judged different, at least `minHardPairs` hard pairs,
   * and at least one pair from every case. A pair judged in several repeats counts once, by its first judgement. The
   * same records and seed give the same sample, ordered by case then pair id, and never longer than `size`. Throws
   * `NotEnoughPairsError`, `NotEnoughHardPairsError`, `SampleTooSmallError` or `HardPairsCrowdOutCasesError` when the
   * judgements cannot satisfy that.
   */
  sample(records: readonly JudgementRecord[]): SampledPair[];
}

/** Stratifies the sample by the judge's verdict, then guarantees case coverage and the hard pairs before filling to size. */
export class SeededPairSampler implements PairSampler {
  private readonly props: z.output<typeof SeededPairSamplerPropsSchema>;

  constructor(props: SeededPairSamplerProps) {
    this.props = SeededPairSamplerPropsSchema.parse(props);
  }

  sample(records: readonly JudgementRecord[]): SampledPair[] {
    const { size, minHardPairs, lineWindow } = this.props;
    const pairs = new Mulberry32SeededRandom({ seed: this.props.seed }).shuffled(this.distinct(records));
    const caseIds = [...new Set(pairs.map((pair) => pair.record.caseId))].sort();
    const hardPairs = pairs.filter((pair) => pair.hard);

    if (pairs.length < size) throw new NotEnoughPairsError({ available: pairs.length, size });
    if (hardPairs.length < minHardPairs) throw new NotEnoughHardPairsError({ available: hardPairs.length, required: minHardPairs, lineWindow });
    if (caseIds.length > size) throw new SampleTooSmallError({ cases: caseIds.length, size });

    const guaranteedHard = this.spreadAcrossCases(hardPairs).slice(0, minHardPairs);
    const uncoveredCases = caseIds.length - new Set(guaranteedHard.map((pair) => pair.record.caseId)).size;
    if (guaranteedHard.length + uncoveredCases > size) throw new HardPairsCrowdOutCasesError({ hardPairs: guaranteedHard.length, uncoveredCases, size });

    const chosen = new Map<string, SampledPair>();
    for (const pair of guaranteedHard) chosen.set(pair.pairId, pair);

    const sameTarget = Math.floor(size / 2);
    this.coverEveryCase({ chosen, pairs, caseIds, sameTarget });
    this.fillStrata({ chosen, pairs, sameTarget });

    return [...chosen.values()].sort((a, b) => a.record.caseId.localeCompare(b.record.caseId) || a.pairId.localeCompare(b.pairId));
  }

  private coverEveryCase(draw: { chosen: Map<string, SampledPair>; pairs: readonly SampledPair[]; caseIds: readonly string[]; sameTarget: number }): void {
    const { chosen, pairs, caseIds, sameTarget } = draw;
    for (const caseId of caseIds) {
      if ([...chosen.values()].some((pair) => pair.record.caseId === caseId)) continue;

      const sameRoom = sameTarget - this.countVerdict(chosen, true);
      const differentRoom = this.props.size - sameTarget - this.countVerdict(chosen, false);
      const wantsSame = sameRoom > differentRoom;
      const candidates = pairs.filter((pair) => pair.record.caseId === caseId);
      const pick = candidates.find((pair) => pair.record.same === wantsSame) ?? candidates[0];
      if (pick !== undefined) chosen.set(pick.pairId, pick);
    }
  }

  private fillStrata(draw: { chosen: Map<string, SampledPair>; pairs: readonly SampledPair[]; sameTarget: number }): void {
    const { chosen, pairs, sameTarget } = draw;
    const { size } = this.props;
    for (const same of [true, false]) {
      const target = same ? sameTarget : size - sameTarget;
      for (const pair of pairs.filter((candidate) => candidate.record.same === same)) {
        if (this.countVerdict(chosen, same) >= target || chosen.size >= size) break;
        chosen.set(pair.pairId, pair);
      }
    }

    for (const pair of pairs) {
      if (chosen.size >= size) break;
      chosen.set(pair.pairId, pair);
    }
  }

  private countVerdict(chosen: ReadonlyMap<string, SampledPair>, same: boolean): number {
    return [...chosen.values()].filter((pair) => pair.record.same === same).length;
  }

  private distinct(records: readonly JudgementRecord[]): SampledPair[] {
    const byId = new Map<string, SampledPair>();
    const inRunOrder = [...records].sort((a, b) => a.run - b.run);
    for (const record of inRunOrder) {
      const pairId = pairIdentity.idOf(record);
      if (!byId.has(pairId)) byId.set(pairId, { pairId, record, hard: this.isHard(record) });
    }
    return [...byId.values()].sort((a, b) => a.pairId.localeCompare(b.pairId));
  }

  private isHard(record: JudgementRecord): boolean {
    if (record.same || record.findingLine === 0 || record.findingPath !== record.issuePath) return false;

    const issueStart = record.issueStartLine ?? record.issueLine;
    const findingStart = record.findingStartLine ?? record.findingLine;
    const gap = Math.max(issueStart, findingStart) - Math.min(record.issueLine, record.findingLine);
    return gap <= this.props.lineWindow;
  }

  private spreadAcrossCases(pairs: readonly SampledPair[]): SampledPair[] {
    const seen = new Set<string>();
    const firstOfEachCase = pairs.filter((pair) => {
      if (seen.has(pair.record.caseId)) return false;
      seen.add(pair.record.caseId);
      return true;
    });
    return [...firstOfEachCase, ...pairs.filter((pair) => !firstOfEachCase.includes(pair))];
  }
}
