import { z } from "zod";

const Mulberry32SeededRandomPropsSchema = z.object({ seed: z.number().int().min(0).describe("The same seed always gives the same sequence.") });
export type Mulberry32SeededRandomProps = z.input<typeof Mulberry32SeededRandomPropsSchema>;

/** A repeatable source of randomness, so a sample can be drawn again exactly. */
export interface SeededRandom {
  /** The next number in [0, 1). */
  next(): number;
  /** A new array with the same items in a seeded random order; the input is left as it was. */
  shuffled<Item>(items: readonly Item[]): Item[];
}

export class Mulberry32SeededRandom implements SeededRandom {
  private state: number;

  constructor(props: Mulberry32SeededRandomProps) {
    this.state = Mulberry32SeededRandomPropsSchema.parse(props).seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(this.state ^ (this.state >>> 15), this.state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }

  shuffled<Item>(items: readonly Item[]): Item[] {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const other = Math.floor(this.next() * (index + 1));
      [result[index], result[other]] = [result[other] as Item, result[index] as Item];
    }
    return result;
  }
}
