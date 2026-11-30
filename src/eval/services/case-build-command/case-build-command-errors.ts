import { z } from "zod";

const CaseBuildUsageErrorPropsSchema = z.object({ detail: z.string() });
export type CaseBuildUsageErrorProps = z.input<typeof CaseBuildUsageErrorPropsSchema>;

/** The `eval:build` arguments are not a valid request; the message carries the usage line. */
export class CaseBuildUsageError extends Error {
  constructor(props: CaseBuildUsageErrorProps) {
    const { detail } = CaseBuildUsageErrorPropsSchema.parse(props);
    super(`${detail}\nusage: npm run eval:build -- <caseId...|--all> [--record]`);
    this.name = "CaseBuildUsageError";
  }
}
