import { describe, expect, it } from "vitest";
import { Mulberry32SeededRandom } from "#src/eval/agreement/services/seeded-random/seeded-random.js";

describe("Mulberry32SeededRandom", () => {
  it("repeats the same sequence for the same seed and differs for another seed", () => {
    const draw = (seed: number) => {
      const random = new Mulberry32SeededRandom({ seed });
      return [random.next(), random.next(), random.next()];
    };

    expect(draw(7)).toEqual(draw(7));
    expect(draw(7)).not.toEqual(draw(8));
  });

  it("stays within [0, 1)", () => {
    const random = new Mulberry32SeededRandom({ seed: 1 });

    const values = Array.from({ length: 1000 }, () => random.next());

    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it("shuffles into the same order for the same seed, keeps every item and leaves the input alone", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    const first = new Mulberry32SeededRandom({ seed: 3 }).shuffled(items);
    const second = new Mulberry32SeededRandom({ seed: 3 }).shuffled(items);

    expect(first).toEqual(second);
    expect(first).not.toEqual(items);
    expect([...first].sort((a, b) => a - b)).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});
