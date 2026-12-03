import { z } from "zod";

const JudgeMismatchErrorPropsSchema = z.object({ baselineJudge: z.string(), runJudge: z.string() });
export type JudgeMismatchErrorProps = z.input<typeof JudgeMismatchErrorPropsSchema>;

/** The baseline and the run were scored by different judges, so their recall is not comparable. */
export class JudgeMismatchError extends Error {
  constructor(props: JudgeMismatchErrorProps) {
    const { baselineJudge, runJudge } = JudgeMismatchErrorPropsSchema.parse(props);
    super(`the baseline was judged by ${baselineJudge} but this run by ${runJudge}; recall is comparable only under one judge, so no comparison is reported`);
    this.name = "JudgeMismatchError";
  }
}

const FileCoverageMismatchErrorPropsSchema = z.object({ baselineRequired: z.boolean(), runRequired: z.boolean() });
export type FileCoverageMismatchErrorProps = z.input<typeof FileCoverageMismatchErrorPropsSchema>;

/** The baseline and the run differ in whether file coverage was required, so a recall difference could come from the setting. */
export class FileCoverageMismatchError extends Error {
  constructor(props: FileCoverageMismatchErrorProps) {
    const { baselineRequired, runRequired } = FileCoverageMismatchErrorPropsSchema.parse(props);
    const describe = (required: boolean): string => (required ? "required" : "not required");
    super(`the baseline ran with file coverage ${describe(baselineRequired)} but this run with it ${describe(runRequired)}; no comparison is reported`);
    this.name = "FileCoverageMismatchError";
  }
}

const EnsembleLensesMismatchErrorPropsSchema = z.object({ baselineLenses: z.array(z.string()), runLenses: z.array(z.string()) });
export type EnsembleLensesMismatchErrorProps = z.input<typeof EnsembleLensesMismatchErrorPropsSchema>;

/** The baseline and the run differ in their lens passes, so a recall difference could come from the ensemble rather than from what the run set out to measure. */
export class EnsembleLensesMismatchError extends Error {
  constructor(props: EnsembleLensesMismatchErrorProps) {
    const { baselineLenses, runLenses } = EnsembleLensesMismatchErrorPropsSchema.parse(props);
    const describe = (lenses: string[]): string => (lenses.length === 0 ? "no lens passes" : `lens passes ${lenses.join(", ")}`);
    super(`the baseline ran with ${describe(baselineLenses)} but this run with ${describe(runLenses)}; no comparison is reported`);
    this.name = "EnsembleLensesMismatchError";
  }
}

const LensSettingsMismatchErrorPropsSchema = z.object({ baselineSettings: z.string(), runSettings: z.string() });
export type LensSettingsMismatchErrorProps = z.input<typeof LensSettingsMismatchErrorPropsSchema>;

/** The baseline and the run ran their lens passes with a different model or turn budget, so a recall difference could come from them. */
export class LensSettingsMismatchError extends Error {
  constructor(props: LensSettingsMismatchErrorProps) {
    const { baselineSettings, runSettings } = LensSettingsMismatchErrorPropsSchema.parse(props);
    super(`the baseline ran its lens passes with ${baselineSettings} but this run with ${runSettings}; no comparison is reported`);
    this.name = "LensSettingsMismatchError";
  }
}

const BaselineDatasetMissingErrorPropsSchema = z.object({ dataset: z.string(), known: z.array(z.string()) });
export type BaselineDatasetMissingErrorProps = z.input<typeof BaselineDatasetMissingErrorPropsSchema>;

/** The run reviewed a dataset the baseline holds no results for. */
export class BaselineDatasetMissingError extends Error {
  constructor(props: BaselineDatasetMissingErrorProps) {
    const { dataset, known } = BaselineDatasetMissingErrorPropsSchema.parse(props);
    super(`the baseline has no results for the dataset ${dataset} (it has ${known.length === 0 ? "none" : known.join(", ")}), so no comparison is reported`);
    this.name = "BaselineDatasetMissingError";
  }
}

const NoComparableCasesErrorPropsSchema = z.object({ dataset: z.string() });
export type NoComparableCasesErrorProps = z.input<typeof NoComparableCasesErrorPropsSchema>;

/** No case of the run is scored in both the run and the baseline. */
export class NoComparableCasesError extends Error {
  constructor(props: NoComparableCasesErrorProps) {
    const { dataset } = NoComparableCasesErrorPropsSchema.parse(props);
    super(`no case of ${dataset} has a recall in both this run and the baseline, so no comparison is reported`);
    this.name = "NoComparableCasesError";
  }
}
