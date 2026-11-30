import { z } from "zod";

const HistoricMissingCommitErrorPropsSchema = z.object({ sha: z.string(), role: z.enum(["base", "head"]) });
export type HistoricMissingCommitErrorProps = z.input<typeof HistoricMissingCommitErrorPropsSchema>;

/** The workspace history does not contain a commit of the recorded change. */
export class HistoricMissingCommitError extends Error {
  constructor(props: HistoricMissingCommitErrorProps) {
    const { sha, role } = HistoricMissingCommitErrorPropsSchema.parse(props);
    super(`the recorded ${role} commit ${sha} is not in the workspace; clone the repository with its full history`);
    this.name = "HistoricMissingCommitError";
  }
}

/** CI results are never collected for a recorded head, so the reviewer must treat every CI outcome as unverified. */
export class HistoricChecksUnavailableError extends Error {
  constructor() {
    super("CI results are not collected when reviewing a recorded head");
    this.name = "HistoricChecksUnavailableError";
  }
}
