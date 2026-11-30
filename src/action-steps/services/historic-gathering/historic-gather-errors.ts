import { z } from "zod";

const HistoricMissingCommitErrorPropsSchema = z.object({ sha: z.string() });
export type HistoricMissingCommitErrorProps = z.input<typeof HistoricMissingCommitErrorPropsSchema>;

/** The workspace history does not contain the base commit of the recorded change. */
export class HistoricMissingCommitError extends Error {
  constructor(props: HistoricMissingCommitErrorProps) {
    const { sha } = HistoricMissingCommitErrorPropsSchema.parse(props);
    super(`the recorded base commit ${sha} is not in the workspace; clone the repository with its full history`);
    this.name = "HistoricMissingCommitError";
  }
}
