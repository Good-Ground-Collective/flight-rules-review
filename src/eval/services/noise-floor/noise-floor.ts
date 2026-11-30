import type { DatasetNoiseFloor } from "#src/eval/models/eval-report/eval-report.js";

/** One scored run's recall. */
export interface RecallObservation {
  dataset: string;
  caseId: string;
  /** The zero-based repeat. */
  run: number;
  recall: number;
}

/** Measures how much recall moves between repeats of the same dataset, so a change is adopted only when it beats that spread. */
export interface NoiseFloor {
  /**
   * Per dataset: one recall value per repeat (the mean over the cases scored in that repeat), summarised by mean, sample
   * sd, min and max, plus the mean over cases of each case's sd across repeats. The scorer's overall `stddev` is never
   * used: it mixes the variance between cases into the figure. A dataset with no observations is absent.
   */
  compute(observations: readonly RecallObservation[]): DatasetNoiseFloor[];
}

export class RecallNoiseFloor implements NoiseFloor {
  compute(observations: readonly RecallObservation[]): DatasetNoiseFloor[] {
    const datasets = [...new Set(observations.map((observation) => observation.dataset))].sort();
    return datasets.map((dataset) => this.forDataset(dataset, observations.filter((observation) => observation.dataset === dataset)));
  }

  private forDataset(dataset: string, observations: readonly RecallObservation[]): DatasetNoiseFloor {
    const perRepeat = this.group(observations, (observation) => String(observation.run)).map((runs) => this.mean(runs.map((run) => run.recall)));
    const perCaseSd = this.group(observations, (observation) => observation.caseId)
      .map((runs) => this.sampleSd(runs.map((run) => run.recall)))
      .filter((sd): sd is number => sd !== undefined);

    const sd = this.sampleSd(perRepeat);
    const meanCaseSd = perCaseSd.length === 0 ? undefined : this.mean(perCaseSd);
    return {
      dataset,
      repeats: perRepeat.length,
      recall: { mean: this.mean(perRepeat), ...(sd === undefined ? {} : { sd }), min: Math.min(...perRepeat), max: Math.max(...perRepeat) },
      ...(meanCaseSd === undefined ? {} : { mean_case_sd: meanCaseSd }),
    };
  }

  private group(observations: readonly RecallObservation[], keyOf: (observation: RecallObservation) => string): RecallObservation[][] {
    const groups = new Map<string, RecallObservation[]>();
    for (const observation of observations) {
      const key = keyOf(observation);
      groups.set(key, [...(groups.get(key) ?? []), observation]);
    }
    return [...groups.values()];
  }

  private mean(values: readonly number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  private sampleSd(values: readonly number[]): number | undefined {
    if (values.length < 2) return undefined;

    const mean = this.mean(values);
    return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
  }
}

export const noiseFloor: NoiseFloor = new RecallNoiseFloor();
