/** What a recorded run says about one dataset: each case's mean recall and the spread across its repeats. */
export interface BaselineDataset {
  /** Mean recall by case id; a case the recorded run never scored is absent. */
  caseRecalls: Record<string, number>;
  /** The sample sd of recall across the repeats of the whole dataset; absent for a single repeat. */
  recallSd?: number;
  /** How many repeats the spread comes from. */
  repeats?: number;
}

/** A recorded run a new run is compared with, and the judge that scored it. */
export interface Baseline {
  judgeModel: string;
  judgePromptSha256: string;
  /** Whether the recorded run required file coverage. */
  requireFileCoverage: boolean;
  /** The lens passes the recorded run's reviews got after their primary pass, in slot order. */
  ensembleLenses: string[];
  /** The model the recorded run's lens passes ran with; absent when it had none. */
  lensModel?: string;
  /** The turn budget the recorded run's lens passes ran with; absent when it had none. */
  lensMaxTurns?: number;
  /** The sha256 of the recorded run's shared lens template; absent when it had no lens passes or was recorded before the hashes were. */
  lensTemplateSha256?: string;
  /** The sha256 of each lens addendum the recorded run's lens passes used, by lens name; absent when it had none or was recorded before the hashes were. */
  lensPromptSha256?: Record<string, string>;
  datasets: Record<string, BaselineDataset>;
}
