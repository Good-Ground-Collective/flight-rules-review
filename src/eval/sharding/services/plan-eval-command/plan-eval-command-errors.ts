import { z } from "zod";

const UnsupportedPassesErrorPropsSchema = z.object({ passes: z.number() });
export type UnsupportedPassesErrorProps = z.input<typeof UnsupportedPassesErrorPropsSchema>;

/** More review passes were requested than the review action performs. */
export class UnsupportedPassesError extends Error {
  constructor(props: UnsupportedPassesErrorProps) {
    const { passes } = UnsupportedPassesErrorPropsSchema.parse(props);
    super(`${passes} passes requested but the review action runs one; passes above 1 need lens passes, which it does not have yet`);
    this.name = "UnsupportedPassesError";
  }
}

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
