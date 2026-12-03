import { z } from "zod";

const DuplicateCaseIdsErrorPropsSchema = z.object({ caseIds: z.array(z.string()).min(1) });
export type DuplicateCaseIdsErrorProps = z.input<typeof DuplicateCaseIdsErrorPropsSchema>;

/** `EVAL_CASE_IDS` names a case more than once, which would review it twice per repeat and skew its weight. */
export class DuplicateCaseIdsError extends Error {
  constructor(props: DuplicateCaseIdsErrorProps) {
    const { caseIds } = DuplicateCaseIdsErrorPropsSchema.parse(props);
    super(`EVAL_CASE_IDS lists these cases more than once: ${caseIds.join(", ")}`);
    this.name = "DuplicateCaseIdsError";
  }
}
