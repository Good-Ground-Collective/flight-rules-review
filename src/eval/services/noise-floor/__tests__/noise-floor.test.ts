import { describe, expect, it } from "vitest";
import { noiseFloor, type RecallObservation } from "#src/eval/services/noise-floor/noise-floor.js";

describe("RecallNoiseFloor", () => {
  const at = (dataset: string, caseId: string, run: number, recall: number): RecallObservation => ({ dataset, caseId, run, recall });

  it("summarises one recall value per repeat, not one per run", () => {
    const [floor] = noiseFloor.compute([at("d", "a", 0, 1), at("d", "b", 0, 0), at("d", "a", 1, 1), at("d", "b", 1, 1), at("d", "a", 2, 0), at("d", "b", 2, 0)]);

    expect(floor?.repeats).toBe(3);
    expect(floor?.recall.mean).toBeCloseTo(0.5, 10);
    expect(floor?.recall.min).toBe(0);
    expect(floor?.recall.max).toBe(1);
    expect(floor?.recall.sd).toBeCloseTo(0.5, 10);
  });

  it("averages each case's sd across repeats", () => {
    const [floor] = noiseFloor.compute([at("d", "steady", 0, 1), at("d", "steady", 1, 1), at("d", "swingy", 0, 1), at("d", "swingy", 1, 0)]);

    expect(floor?.mean_case_sd).toBeCloseTo(Math.SQRT1_2 / 2, 10);
  });

  it("keeps datasets apart and sorts them by name", () => {
    const floors = noiseFloor.compute([at("zeta", "a", 0, 1), at("alpha", "a", 0, 0.25), at("alpha", "a", 1, 0.75)]);

    expect(floors.map((floor) => floor.dataset)).toEqual(["alpha", "zeta"]);
    expect(floors[0]?.recall).toMatchObject({ mean: 0.5, min: 0.25, max: 0.75 });
    expect(floors[1]?.recall).toEqual({ mean: 1, min: 1, max: 1 });
  });

  it("omits the spreads that a single repeat cannot support", () => {
    const [floor] = noiseFloor.compute([at("d", "a", 0, 0.5), at("d", "b", 0, 1)]);

    expect(floor).toEqual({ dataset: "d", repeats: 1, recall: { mean: 0.75, min: 0.75, max: 0.75 } });
  });

  it("reports nothing for no observations", () => {
    expect(noiseFloor.compute([])).toEqual([]);
  });
});
