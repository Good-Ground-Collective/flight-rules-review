import { z } from "zod";

const NotEnoughPairsErrorPropsSchema = z.object({ available: z.number().int(), size: z.number().int() });
export type NotEnoughPairsErrorProps = z.input<typeof NotEnoughPairsErrorPropsSchema>;

/** The judgements hold fewer distinct pairs than the sample asks for. */
export class NotEnoughPairsError extends Error {
  constructor(props: NotEnoughPairsErrorProps) {
    const { available, size } = NotEnoughPairsErrorPropsSchema.parse(props);
    super(`the judgements hold ${available} distinct pairs but the sample needs ${size}`);
    this.name = "NotEnoughPairsError";
  }
}

const NotEnoughHardPairsErrorPropsSchema = z.object({ available: z.number().int(), required: z.number().int(), lineWindow: z.number().int() });
export type NotEnoughHardPairsErrorProps = z.input<typeof NotEnoughHardPairsErrorPropsSchema>;

/** The judgements hold fewer hard pairs than the sample must include. */
export class NotEnoughHardPairsError extends Error {
  constructor(props: NotEnoughHardPairsErrorProps) {
    const { available, required, lineWindow } = NotEnoughHardPairsErrorPropsSchema.parse(props);
    super(`the judgements hold ${available} hard pairs (same path, within ${lineWindow} lines, judged different) but the sample needs ${required}`);
    this.name = "NotEnoughHardPairsError";
  }
}

const SampleTooSmallErrorPropsSchema = z.object({ cases: z.number().int(), size: z.number().int() });
export type SampleTooSmallErrorProps = z.input<typeof SampleTooSmallErrorPropsSchema>;

/** The sample cannot hold one pair from every case. */
export class SampleTooSmallError extends Error {
  constructor(props: SampleTooSmallErrorProps) {
    const { cases, size } = SampleTooSmallErrorPropsSchema.parse(props);
    super(`a sample of ${size} pairs cannot represent ${cases} cases`);
    this.name = "SampleTooSmallError";
  }
}

const HardPairsCrowdOutCasesErrorPropsSchema = z.object({ hardPairs: z.number().int(), uncoveredCases: z.number().int(), size: z.number().int() });
export type HardPairsCrowdOutCasesErrorProps = z.input<typeof HardPairsCrowdOutCasesErrorPropsSchema>;

/** The hard pairs sit in so few cases that they leave no room for one pair from each other case. */
export class HardPairsCrowdOutCasesError extends Error {
  constructor(props: HardPairsCrowdOutCasesErrorProps) {
    const { hardPairs, uncoveredCases, size } = HardPairsCrowdOutCasesErrorPropsSchema.parse(props);
    super(`${hardPairs} hard pairs and one pair from each of ${uncoveredCases} other cases need more than the ${size} pairs of the sample`);
    this.name = "HardPairsCrowdOutCasesError";
  }
}
